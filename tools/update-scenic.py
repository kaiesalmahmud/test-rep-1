"""Makes site/data/scenic.json, the parks and viewpoints worth a stop in the US.

Run: pip install pyarrow pandas shapely pillow, then
     python tools/update-scenic.py <an empty folder for downloads>
It takes about ten minutes. A second run with the same folder reuses what it holds,
so give an empty one for new data. It uses only free sources that need no key:

- Overture Maps (https://docs.overturemaps.org/attribution/): parks, summits,
  waterfalls and viewpoints from OpenStreetMap (ODbL), and visitor centers.
- Wikidata (CC0): in how many languages Wikipedia has a page about a place, which
  stands in for how well known it is.
- Valhalla at FOSSGIS: whether a road leads there. One call a second.
- Terrain Tiles on AWS (https://registry.opendata.aws/terrain-tiles/): whether land
  blocks the view of the rising or setting sun.

Each row is [lat, lon, name, languages, sunrise, sunset, detail]. The two for the sun
have a bit for each way in SIDES, set where the view is open, or are 0 for a place
that is not a view of it. `detail` is the entrance, or the park that a
viewpoint is in. A big park has one row for each entrance.
"""

import json
import math
import os
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import shapely
from PIL import Image

WORK = Path(sys.argv[1])
SITE = Path(__file__).resolve().parent.parent / 'site' / 'data'
AGENT = 'scenic-stops-list/1.0'
KM = 111.195  # in a degree of latitude
FAMOUS_ENOUGH = 3  # languages
PEAK_ENOUGH = 6  # since some Wikipedias have a page for every hill, so these
# count half, unless they are in a famous park
VIEW_NAME = r'(?i)view|vista|overlook|outlook|lookout|point|summit|sunset|sunrise|panorama|scenic|observation'
NOT_A_VIEW = r'(?i)plane|aircraft|airport|rail|train|bird|wildlife|blind|webcam|camera|parking|closed|private|cafe|restaurant|trailhead|photo'
NO_NAME = r'(?i)^(?:the |a )?(?:scenic |city |lake |river |ocean |north |south |east |west )*(?:overlook|view|viewpoint|vista|vista point|lookout|outlook|point|observation (?:deck|tower|point))$'
# The first takes a permit and a long walk, and the second is on private land.
NOT_OPEN = ['Havasu Falls', 'The Geyser']
# Other visitor centers, and entrances to something else than the park.
NOT_A_DOOR = r'(?i)convention|tourism|rental|shop|store|hospital|school|hotel|parking|military|army|command|universit|academy|chamber|\bscout|library|roundabout|renfest|commercial|arboretum|botanical|plantation|trail\b.*entrance|meet minneapolis|trenton|blixseth|arcosanti'
GOOD = r'(?i)national park|national monument|state park|state beach|recreation area|conservation area|national seashore|national lakeshore|national preserve|mountain park|tribal park|waterfall|geyser|hot spring|beach|natural arch|rock formation|monolith|butte|mesa|granite dome|desert|scenic viewpoint|scenic route|wildlife refuge|nature reserve|canyon|show cave|valley|badlands|landform|protected area'
BAD = r'(?i)urban park|square|botanical|arboretum|neighborhood|cemetery|museum|\bfort\b|military|historic|\bhouse\b|building|sculpture|\bcity\b|county seat|township|village|town in|civil town|hotel|\bfilm|human|canada|qu[eé]bec|mexico|provincial|skyscraper|incident|hiking trail|national scenic trail|rail trail|golf|zoo|amusement|theme park|sect|census|ghost town|battlefield|plantation|memorial|archaeological|playground|organization|surf'
NATIONAL = r'National Park of the United States|National Monument of the United States|national park\b|national monument'


def kept(name, make):
    """The result of a step, from the folder if an earlier run left it there."""
    path = WORK / f'{name}.pkl'
    if not path.exists():
        start = time.time()
        pd.to_pickle(make(), path)
        print(f'{name}: {time.time() - start:.0f} s', flush=True)
    return pd.read_pickle(path)


# Overture Maps

def overture(kind, where, columns, is_whole=True):
    proxy = os.environ.get('HTTPS_PROXY')
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **({'proxy_options': proxy} if proxy else {}))
    release = max(item.path for item in s3.get_file_info(fs.FileSelector('overturemaps-us-west-2/release')))
    box = (pc.field('bbox', 'xmin') > -125) & (pc.field('bbox', 'xmax') < -66.5) & (pc.field('bbox', 'ymin') > 24.4) & (pc.field('bbox', 'ymax') < 49.4)
    data = ds.dataset(f'{release}/{kind}/', filesystem=s3, format='parquet')
    fields = {name: pc.field(*path) if isinstance(path, tuple) else pc.field(path) for name, path in columns.items()}
    return data.scanner(columns=fields, filter=box & where if is_whole else where).to_table().to_pandas()


NAME = ('names', 'primary')
BASE = {'id': 'id', 'kind': 'class', 'wikidata': 'wikidata', 'name': NAME, 'west': ('bbox', 'xmin'), 'east': ('bbox', 'xmax'), 'south': ('bbox', 'ymin'), 'north': ('bbox', 'ymax')}


def find_places():
    named = pc.field(*NAME).is_valid()
    linked = named & pc.field('wikidata').is_valid()
    parts = {
        'view': ('infrastructure', named & (pc.field('class') == 'viewpoint')),
        'park': ('land_use', linked & pc.field('subtype').isin(['protected', 'park'])),
        'land': ('land', linked & pc.field('class').isin(['peak', 'volcano', 'rock', 'cliff', 'beach', 'bare_rock', 'sand', 'cave_entrance'])),
        'water': ('water', linked & pc.field('class').isin(['waterfall', 'geyser', 'hot_spring'])),
    }
    places = pd.concat([overture(f'theme=base/type={kind}', where, BASE).assign(group=group) for group, (kind, where) in parts.items()], ignore_index=True)
    places['wikidata'] = places.wikidata.str.extract(r'(Q\d+)')[0]
    return places.assign(lat=(places.south + places.north) / 2, lon=(places.west + places.east) / 2)


def find_entrances():
    where = pc.match_substring_regex(pc.field(*NAME), r'(?i)visitor.? cent|entrance|contact station|ranger station')
    fields = {'name': NAME, 'lat': ('bbox', 'ymin'), 'lon': ('bbox', 'xmin')}
    listed = overture('theme=places/type=place', where & (pc.field('confidence') > 0.6), {**fields, 'confidence': 'confidence'})
    mapped = overture('theme=base/type=infrastructure', where & (pc.field('class') == 'information'), fields).assign(confidence=1)
    return pd.concat([mapped, listed], ignore_index=True)


def find_neighbors():
    where = (pc.field('subtype') == 'country') & (pc.field('class') == 'land') & pc.field('country').isin(['CA', 'MX'])
    return overture('theme=divisions/type=division_area', where, {'geometry': 'geometry'}, is_whole=False)


# Wikidata

def ask_wikidata(query):
    for wait in (5, 15, 45):
        done = subprocess.run(['curl', '-sS', '-m', '58', '-A', AGENT, '-H', 'Accept: application/sparql-results+json', '--data-urlencode', f'query={query}', 'https://query.wikidata.org/sparql'], capture_output=True, text=True)
        try:
            return [{name: cell['value'] for name, cell in row.items()} for row in json.loads(done.stdout)['results']['bindings']]
        except (ValueError, KeyError):
            time.sleep(wait)
    raise RuntimeError('Wikidata is not answering.')


def count_languages(ids):
    counts = {}
    for i in range(0, len(ids), 900):
        values = ' '.join(f'wd:{item}' for item in ids[i:i + 900])
        for row in ask_wikidata(f'SELECT ?i ?n WHERE {{ VALUES ?i {{ {values} }} ?i wikibase:sitelinks ?n. FILTER(?n >= {FAMOUS_ENOUGH}) }}'):
            counts[row['i'].rsplit('/', 1)[1]] = int(row['n'])
    return counts


def describe(ids):
    about = {}
    for i in range(0, len(ids), 300):
        values = ' '.join(f'wd:{item}' for item in ids[i:i + 300])
        for row in ask_wikidata(f'''SELECT ?i (SAMPLE(?p) AS ?point) (SAMPLE(?t) AS ?title) (GROUP_CONCAT(DISTINCT ?k; separator="|") AS ?kinds) WHERE {{
          VALUES ?i {{ {values} }} OPTIONAL {{ ?i wdt:P625 ?p }}
          OPTIONAL {{ ?page schema:about ?i; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t }}
          OPTIONAL {{ ?i wdt:P31/rdfs:label ?k. FILTER(lang(?k) = "en") }} }} GROUP BY ?i'''):
            about[row.pop('i').rsplit('/', 1)[1]] = row
    return about


# Roads

def km_between(lat, lon, other_lat, other_lon):
    return np.hypot(lat - other_lat, (lon - other_lon) * np.cos(np.radians(lat))) * KM


def find_roads(points):
    """The closest place on a road that a car may use, or None, for each (lat, lon)."""
    found = {}
    for i in range(0, len(points), 40):
        batch = points[i:i + 40]
        question = json.dumps({'locations': [{'lat': lat, 'lon': lon} for lat, lon in batch], 'costing': 'auto'})
        answer = None
        for wait in (1.05, 5, 20):
            done = subprocess.run(['curl', '-sS', '-m', '30', '-A', AGENT, '-H', 'Content-Type: application/json', '-d', question, 'https://valhalla1.openstreetmap.de/locate'], capture_output=True, text=True)
            time.sleep(wait)
            try:
                answer = json.loads(done.stdout)
                if isinstance(answer, list):
                    break
            except ValueError:
                pass
        if not isinstance(answer, list):
            raise RuntimeError(f'Valhalla is not answering: {done.stdout[:200]}')
        for point, place in zip(batch, answer):
            edges = [(edge['correlated_lat'], edge['correlated_lon']) for edge in place.get('edges') or []]
            found[point] = min(edges, key=lambda edge: km_between(*point, *edge), default=None)
    return found


# The view of the sun

ZOOM = 11
STEPS = [.15, .3, .5, .8, 1.2, 1.8, 2.5, 3.5, 5, 7, 10, 14, 20]  # km
# Where the sun rises and sets over the year, in most of the country.
SIDES = [range(60, 125, 8), range(236, 301, 8)]


def pixel(lat, lon):
    size = 2 ** ZOOM * 256
    return (lon + 180) / 360 * size, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * size


def look(points):
    """The open ways toward the sunrise and the sunset, as bits, for each (lat, lon). A
    way is open if nothing rises more than 1.5 degrees above the horizon. Most of a side
    has to be, and its land has to fall away, or it is 0."""
    tiles = WORK / 'tiles'
    tiles.mkdir(exist_ok=True)

    def along(lat, lon, way, km):
        return lat + km * math.cos(math.radians(way)) / KM, lon + km * math.sin(math.radians(way)) / KM / math.cos(math.radians(lat))

    def tile_of(lat, lon):
        x, y = pixel(lat, lon)
        return int(x // 256), int(y // 256)

    def fetch(tile):
        path = tiles / f'{tile[0]}_{tile[1]}.png'
        if not path.exists():
            subprocess.run(['curl', '-sSf', '-m', '60', '--retry', '3', '-o', path, f'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{ZOOM}/{tile[0]}/{tile[1]}.png'], check=True)

    needed = {tile_of(*along(lat, lon, way, km)) for lat, lon in points for ways in SIDES for way in ways for km in [0, *STEPS]}
    with ThreadPoolExecutor(16) as pool:
        list(pool.map(fetch, sorted(needed)))
    loaded = {}

    def height(lat, lon):
        tile = tile_of(lat, lon)
        if tile not in loaded:
            if len(loaded) > 300:
                loaded.clear()
            loaded[tile] = np.asarray(Image.open(tiles / f'{tile[0]}_{tile[1]}.png').convert('RGB')).astype(float)
        x, y = pixel(lat, lon)
        red, green, blue = loaded[tile][int(y % 256), int(x % 256)]
        return red * 256 + green + blue / 256 - 32768

    seen = {}
    for lat, lon in sorted(points):
        eye = height(lat, lon) + 2
        sun = []
        for ways in SIDES:
            rises, drops = [], []
            for way in ways:
                heights = [(km, height(*along(lat, lon, way, km))) for km in STEPS]
                # The ground curves away, less what the air bends the light.
                rises.append(max(math.degrees(math.atan2(land - eye - km * km * .0675, km * 1000)) for km, land in heights))
                drops.append(max(eye - land for km, land in heights if km <= 5))
            is_view = np.median(rises) <= 1.5 and np.median(drops) >= 40
            sun.append(sum(1 << i for i, rise in enumerate(rises) if rise <= 1.5) if is_view else 0)
        seen[lat, lon] = tuple(sun)
    return seen


# Putting it together

places = kept('places', find_places)
entrances = kept('entrances', find_entrances)
entrances = entrances[~entrances.name.str.contains(NOT_A_DOOR)]
languages = kept('languages', lambda: count_languages(sorted(places.wikidata.dropna().unique())))
about = kept('about', lambda: describe(sorted(languages)))
# Beaches and capes can lie just outside these coarse outlines, so they are widened,
# and what is across the border is left out by its own outline.
outlines = shapely.union_all([shapely.Polygon(ring) for rings in json.loads((SITE / 'states.json').read_text()).values() for ring in rings]).buffer(.01)
shapely.prepare(outlines)
abroad = shapely.from_wkb(kept('neighbors', find_neighbors).geometry)
for area in abroad:
    shapely.prepare(area)

places['fame'] = places.wikidata.map(languages).fillna(0).astype(int)
for field in ('point', 'title', 'kinds'):
    places[field] = places.wikidata.map(lambda item: about.get(item, {}).get(field, ''))


def is_same(row):
    """Some places on the map are linked to a page about something else."""
    words = lambda text: set(re.findall(r'[a-z]{3,}', text.lower())) - {'park', 'state', 'national', 'the', 'and', 'area', 'mount', 'falls', 'fall', 'beach', 'mountain'}
    return bool(words(row.name_) & words(row.title)) or row.name_.lower() == row.title.lower()


famous = places[(places.fame >= FAMOUS_ENOUGH) & (places.title != '')].rename(columns={'name': 'name_'})
famous = famous[[is_same(row) for row in famous.itertuples()]].rename(columns={'name_': 'name'})
is_national = famous.kinds.str.contains(NATIONAL)
is_peak = famous.kind.isin(['peak', 'volcano']) & ~famous.kinds.str.contains(BAD)
is_scenic = famous.kinds.str.contains(GOOD) & ~famous.kinds.str.contains(BAD)
is_sight = (famous.group == 'park') & famous.name.str.contains(r'National Park$|National Monument$|National Memorial$|State Park$') & ~famous.kinds.str.contains(r'(?i)cemetery|sculpture|urban|museum|\bfort\b|military|building|canada|mexico')
famous = famous[(is_peak & (famous.fame >= PEAK_ENOUGH)) | (~is_peak & (is_national | is_scenic | is_sight))]
famous = famous[~famous.name.isin(NOT_OPEN) & ~famous.name.str.contains(r'National Forests?$')]
famous = famous.sort_values('fame', ascending=False).drop_duplicates('wikidata')

outline_ids = list(famous[famous.group == 'park'].id)
outline = kept('outlines', lambda: overture('theme=base/type=land_use', pc.field('id').isin(outline_ids), {'id': 'id', 'geometry': 'geometry'}))
outline = dict(zip(outline.id, shapely.from_wkb(outline.geometry)))

views = places[(places.group == 'view') & places.name.str.contains(VIEW_NAME) & ~places.name.str.contains(NOT_A_VIEW) & ~places.name.str.contains(NO_NAME)]
parks = [(shape, name, fame) for name, fame, shape in ((place.name, place.fame, outline.get(place.id)) for place in famous.itertuples()) if shape is not None and fame >= 4]
tree = shapely.STRtree([shape for shape, _, _ in parks])


def park_around(place):
    """The name and fame of the best known park that a place is in."""
    around = [parks[i][1:] for i in tree.query(shapely.Point(place.lon, place.lat), predicate='within')]
    return max(around, key=lambda park: park[1], default=('', 0))


is_hill = famous.kind.isin(['peak', 'volcano']) & np.array([park_around(place)[1] < 10 for place in famous.itertuples()])
famous.loc[is_hill, 'fame'] //= 2
spots = []  # lat, lon, name, fame, detail, how
for place in famous.itertuples():
    lat, lon = place.lat, place.lon
    if place.point:
        lon, lat = map(float, re.findall(r'-?\d+(?:\.\d+)?', place.point)[:2])
    shape = outline.get(place.id)
    size = max(place.north - place.south, place.east - place.west) * KM
    doors = []
    if shape is not None and size > 6:
        near = entrances[entrances.lon.between(place.west - .02, place.east + .02) & entrances.lat.between(place.south - .02, place.north + .02)]
        near = near[shapely.contains_xy(shape.buffer(.005), near.lon, near.lat)].sort_values('confidence', ascending=False)
        for door in near.itertuples():
            if all(km_between(door.lat, door.lon, other.lat, other.lon) > 3 for other in doors):
                doors.append(door)
    if doors:
        spots += [(door.lat, door.lon, place.name, place.fame, door.name, 'door') for door in doors]
    else:
        spots.append((lat, lon, place.name, place.fame, '', 'peak' if place.group == 'land' else 'middle'))
for view in views.drop_duplicates(['name', 'lat', 'lon']).itertuples():
    spots.append((view.lat, view.lon, view.name, view.fame, park_around(view)[0], 'view'))
spots = pd.DataFrame(spots, columns=['lat', 'lon', 'name', 'fame', 'detail', 'how']).round({'lat': 5, 'lon': 5})
spots = spots[shapely.contains_xy(outlines, spots.lon, spots.lat) & ~np.any([shapely.contains_xy(area, spots.lon, spots.lat) for area in abroad], axis=0)]
print(f'{len(spots)} places before looking for roads', flush=True)

roads = kept('roads', lambda: find_roads(sorted({(row.lat, row.lon) for row in spots.itertuples()})))
spots['road'] = [roads.get((row.lat, row.lon)) for row in spots.itertuples()]
spots = spots[spots.road.notna()]
spots['walk'] = [km_between(row.lat, row.lon, *row.road) for row in spots.itertuples()]
# A summit or a view counts if a car gets there. The middle of a park can be further
# from a road, and the road is then the place to go.
limits = {'door': .5, 'middle': 1, 'peak': .15, 'view': .15}
spots = spots[spots.walk <= spots.how.map(limits)]
is_off = (spots.how == 'middle') & (spots.walk > .2)
spots.loc[is_off, 'lat'] = [road[0] for road in spots.road[is_off]]
spots.loc[is_off, 'lon'] = [road[1] for road in spots.road[is_off]]

high = spots[spots.how.isin(['view', 'peak'])]
suns = kept('suns', lambda: look({(row.lat, row.lon) for row in high.itertuples()}))
sun = [suns.get((row.lat, row.lon), (0, 0)) if row.how in ('view', 'peak') else (0, 0) for row in spots.itertuples()]
spots['sunrise'], spots['sunset'] = zip(*sun)
spots['sun'] = (spots.sunrise > 0) * 1 + (spots.sunset > 0) * 1
# A viewpoint that few have written about has to earn its place with its view.
spots = spots[(spots.fame >= FAMOUS_ENOUGH) | (spots.sun > 0)]
spots = spots.sort_values(['fame', 'sun'], ascending=False)

rows, cells = [], {}
for spot in spots.itertuples():
    lat, lon = round(spot.lat, 4), round(spot.lon, 4)
    # The map often has several viewpoints around one parking lot.
    cell = (round(lat * 50), round(lon * 50))
    beside = [other for x in (-1, 0, 1) for y in (-1, 0, 1) for other in cells.get((cell[0] + x, cell[1] + y), [])]
    if spot.how == 'view' and any(km_between(lat, lon, other[0], other[1]) < 1 and (other[4] or other[5] or not spot.sun) for other in beside):
        continue
    # Parks can share an entrance, and one stop there is enough.
    if any(km_between(lat, lon, other[0], other[1]) < .1 for other in beside):
        continue
    detail = '' if spot.detail == spot.name else spot.detail
    row = [lat, lon, ' '.join(spot.name.split()), int(spot.fame), int(spot.sunrise), int(spot.sunset), ' '.join(detail.split())]
    cells.setdefault(cell, []).append(row)
    rows.append(row)
if len(rows) < 2000:
    raise RuntimeError(f'Only {len(rows)} places, so nothing was changed.')
(SITE / 'scenic.json').write_text('[\n' + ',\n'.join(json.dumps(row, ensure_ascii=False, separators=(',', ':')) for row in sorted(rows)) + '\n]\n', encoding='utf-8')
print(f'Saved {len(rows)} places.')
