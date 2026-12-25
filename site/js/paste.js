// Reads a copied link from the clipboard, or other text if it holds no link,
// or '' if it holds neither.
//
// Safari's readText() leaves out whatever was copied as a link, as apps on an
// iPhone often do, so read() comes first. It is asked only once, because an
// iPhone asks for permission each time.
export async function readClipboard(clipboard) {
  const texts = clipboard.read ? await readItems(clipboard) : [await clipboard.readText()];
  const all = texts.join('\n');
  return all.match(/https?:\/\/\S+/)?.[0] ?? all.replace(/\s+/g, ' ').trim();
}

async function readItems(clipboard) {
  const texts = [];
  for (const item of await clipboard.read()) {
    for (const type of ['text/uri-list', 'text/plain']) {
      if (item.types.includes(type)) texts.push(await (await item.getType(type)).text());
    }
  }
  return texts;
}
