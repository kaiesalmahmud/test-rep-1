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
  const items = await clipboard.read();
  const texts = [];
  for (const type of ['text/uri-list', 'text/plain']) {
    for (const item of items.filter(({ types }) => types.includes(type))) {
      try {
        const text = await (await item.getType(type)).text();
        // Lines that start with # are comments in a list of links.
        texts.push(type === 'text/uri-list' ? text.replace(/^#.*/gm, '') : text);
      } catch {
        // Another kind may still hold the link.
      }
    }
  }
  return texts;
}

// What the form's main button does: with no link yet it pastes one first, where
// the browser lets a page do that.
export function mainAction(link, canPaste) {
  const pastes = canPaste && !link.trim();
  return { pastes, label: pastes ? 'Paste link and show weather' : 'Show weather' };
}
