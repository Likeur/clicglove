// The latest recording, in the extension's private storage (OPFS).
const root = () => navigator.storage.getDirectory();

/** Written as it comes: a long recording does not fit in memory. */
export async function open(name) {
  const handle = await (await root()).getFileHandle(name, { create: true });
  return handle.createWritable();
}

export async function save(name, data) {
  const stream = await open(name);
  await stream.write(data);
  await stream.close();
}

export async function load(name) {
  return (await (await root()).getFileHandle(name)).getFile();
}

export async function remove(name) {
  await (await root()).removeEntry(name).catch(() => {});
}

/** Version 1.0 named these files in French: rename them, so an existing recording still opens. */
export async function adopt() {
  const folder = await root();
  for (const [old, name] of [['projet.json', 'project.json'], ['ecran.mp4', 'screen.mp4'], ['voix.mp4', 'voice.mp4']]) {
    await folder.getFileHandle(old).then((file) => file.move(name)).catch(() => {});
  }
}
