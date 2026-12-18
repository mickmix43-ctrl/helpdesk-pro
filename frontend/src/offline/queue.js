// A small box on this device (IndexedDB) that holds tickets created while the server was
// unreachable. Each entry stays here until it has been sent.
//
// entry = { id, userId, createdAt, form, files, ticketId, ticketNo, error }
//   id        random id, also sent to the server so a retry never creates a duplicate ticket
//   files     File objects chosen in the form (uploaded after the ticket exists)
//   ticketId  set once the ticket was created but some files still have to be uploaded
//   error     set when the server refused the ticket (it is kept so the user can read why)

const DB_NAME = "helpdesk-offline";
const STORE = "tickets";
const MAX_WAITING_PER_USER = 20;

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function run(mode, makeRequest) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE, mode);
        const request = makeRequest(transaction.objectStore(STORE));

        transaction.oncomplete = () => {
          db.close();
          resolve(request ? request.result : undefined);
        };
        transaction.onerror = () => {
          db.close();
          reject(transaction.error);
        };
        transaction.onabort = () => {
          db.close();
          reject(transaction.error);
        };
      }),
  );
}

// Lets other parts of the page (counters, lists) refresh themselves
function notifyChanged() {
  window.dispatchEvent(new Event("offline-queue:changed"));
}

export function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Only this person's entries, oldest first (a shared computer never shows someone else's tickets)
export async function listQueued(userId) {
  const all = await run("readonly", (store) => store.getAll());

  return all
    .filter((item) => item.userId === userId)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function enqueueTicket({ id, userId, form, files }) {
  const waiting = await listQueued(userId);

  if (waiting.length >= MAX_WAITING_PER_USER) {
    throw new Error("Too many tickets are waiting on this device. Please wait until they are sent.");
  }

  await run("readwrite", (store) =>
    store.put({
      id,
      userId,
      createdAt: Date.now(),
      form,
      files,
      ticketId: null,
      ticketNo: null,
      error: "",
    }),
  );

  notifyChanged();
}

export async function updateQueued(item) {
  await run("readwrite", (store) => store.put(item));
  notifyChanged();
}

export async function removeQueued(id) {
  await run("readwrite", (store) => store.delete(id));
  notifyChanged();
}
