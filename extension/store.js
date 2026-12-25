// Le dernier enregistrement, dans l'espace privé de l'extension (OPFS).
const root = () => navigator.storage.getDirectory();

/** Écrit au fil de l'eau : un long enregistrement ne tient pas en mémoire. */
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
