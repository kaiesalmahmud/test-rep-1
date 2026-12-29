---
title: Name towns from a list in the app
status: done
owner: claude
depends: 0018-weathermile-name
---

## Why

Naming towns asks Photon up to 24 times a trip, and Photon is offered for very
occasional searches. With the list in the app, names appear at once and the points
along a drive are not sent there.

## Acceptance criteria

- [ ] Each point names a well-known town within 50 km, without asking Photon
- [ ] A trip loads only the parts of the list that it passes
- [ ] Where no town is near, or a part does not load, the distance still says where
      the point is, and the next trip tries that part again
- [ ] The list covers the world, can be made again with a script, and GeoNames is
      credited on the page
- [ ] Photon is still used to find places without coordinates
