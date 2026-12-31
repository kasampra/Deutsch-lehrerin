// Keeps the downloaded speech model on this device. The browser's own cache for web files
// does not work inside every desktop window, so this uses IndexedDB everywhere.
const DATABASE = 'deutsch-lehrerin-speech';
const FILES = 'files';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(FILES);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (files: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      // strict: only finished once the file is really on the disk
      const transaction = database.transaction(FILES, mode, { durability: 'strict' });
      const request = action(transaction.objectStore(FILES));
      // A full disk is only reported when the transaction ends
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error ?? request.error);
    });
  } finally {
    database.close();
  }
}

type Progress = (state: { progress: number; loaded: number; total: number }) => void;

/** The storage that the speech library asks for its files. */
export const modelStore = {
  async match(url: string): Promise<Response | undefined> {
    const file = await run<ArrayBuffer | undefined>('readonly', (files) => files.get(url));
    return file && new Response(file, { headers: { 'Content-Length': String(file.byteLength) } });
  },

  async put(url: string, response: Response, onProgress?: Progress): Promise<void> {
    const total = Number(response.headers.get('Content-Length')) || 0;
    const parts: Uint8Array<ArrayBuffer>[] = [];
    let loaded = 0;
    const reader = response.body!.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      loaded += value.length;
      onProgress?.({ progress: total ? (loaded / total) * 100 : 0, loaded, total });
    }
    // Not a Blob: Chrome can fail to read a stored Blob back after a restart
    const file = new Uint8Array(loaded);
    let position = 0;
    for (const part of parts) {
      file.set(part, position);
      position += part.length;
    }
    await run('readwrite', (files) => files.put(file.buffer, url));
  },
};

export async function clearModelStore(): Promise<void> {
  await run('readwrite', (files) => files.clear());
}
