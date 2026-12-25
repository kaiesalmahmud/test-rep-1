// Reads a copied link from the clipboard, or '' if it holds no text.
//
// Safari's readText() leaves out whatever was copied as a link, as apps on an
// iPhone often do, so read() comes first. It is asked only once, because an
// iPhone asks for permission each time.
export async function readClipboard(clipboard) {
  if (!clipboard.read) return (await clipboard.readText()).trim();
  const texts = [];
  for (const item of await clipboard.read()) {
    for (const type of ['text/uri-list', 'text/plain']) {
      if (item.types.includes(type)) texts.push((await (await item.getType(type)).text()).trim());
    }
  }
  return texts.find((text) => /https?:\/\//.test(text)) ?? texts.find(Boolean) ?? '';
}
