/**
 * Compares a restored backup with a reference database. Run with mongosh, by
 * .github/workflows/db-restore-test.yml.
 *
 *   RESTORED_URI  the throwaway database that the backup was restored into
 *   REFERENCE_URI the database to compare with (only ever read)
 *   DUMPED_AT     ISO time of the dump; explains what changed in the reference since
 *   STRICT=1      any difference is a failure (reference has not moved since the dump)
 *
 * The repository is public, and so are its Actions logs. Print counts and collection
 * names only: never a document, an id, a file name, an address or an error's text.
 */
const crypto = require('crypto');

const strict = process.env.STRICT === '1';
const dumpedAt = process.env.DUMPED_AT ? new Date(process.env.DUMPED_AT) : null;
const problems = [];

function open(uri, label) {
  try {
    return connect(uri);
  } catch (error) {
    print(`${label}: could not connect (${error.codeName || error.name})`);
    quit(1);
  }
}

const hash = (value) =>
  crypto.createHash('sha256').update(EJSON.stringify(value, { relaxed: false })).digest('base64');

/** Everything needed to compare: a hash per document, the options and the indexes. */
function inventory(database) {
  const collections = {};
  for (const info of database.getCollectionInfos()) {
    if (info.name.startsWith('system.')) continue;
    const entry = { type: info.type, options: hash(info.options || {}), docs: new Map(), indexes: [] };
    if (info.type === 'collection') {
      const collection = database.getCollection(info.name);
      collection.find().forEach((doc) => {
        const touched = [doc.updatedAt, doc.createdAt, doc.uploadDate].filter((d) => d instanceof Date);
        if (doc._id instanceof ObjectId) touched.push(doc._id.getTimestamp());
        entry.docs.set(hash(doc._id), {
          hash: hash(doc),
          newest: touched.length ? Math.max(...touched.map((d) => d.getTime())) : 0,
        });
      });
      entry.indexes = collection
        .getIndexes()
        .map(({ ns, background, ...index }) => hash(Object.entries(index).sort(([a], [b]) => (a < b ? -1 : 1))))
        .sort();
      entry.expires = collection.getIndexes().some((index) => index.expireAfterSeconds !== undefined);
    }
    collections[info.name] = entry;
  }
  return collections;
}

/** Every uploaded file must have all its pieces, in order, adding up to its size. */
function checkFiles(database, names) {
  for (const name of names.filter((n) => n.endsWith('.files'))) {
    const bucket = name.slice(0, -'.files'.length);
    let files = 0;
    let bytes = 0;
    let broken = 0;
    const known = new Set();
    database.getCollection(name).find().forEach((file) => {
      const length = Number(file.length);
      const expected = Math.ceil(length / Number(file.chunkSize));
      let n = 0;
      let size = 0;
      let inOrder = true;
      database.getCollection(`${bucket}.chunks`).find({ files_id: file._id }).sort({ n: 1 }).forEach((chunk) => {
        if (Number(chunk.n) !== n) inOrder = false;
        n += 1;
        size += chunk.data.length();
      });
      if (!inOrder || n !== expected || size !== length) broken += 1;
      files += 1;
      bytes += size;
      known.add(hash(file._id));
    });
    let loose = 0;
    database.getCollection(`${bucket}.chunks`).find({}, { files_id: 1 }).forEach((chunk) => {
      if (!known.has(hash(chunk.files_id))) loose += 1;
    });
    print(`Files in "${bucket}": ${files}, ${(bytes / 1024).toFixed(0)} KB, incomplete: ${broken}, loose pieces: ${loose}`);
    if (broken) problems.push(`${broken} incomplete file(s) in ${bucket}`);
  }
}

const restoredDb = open(process.env.RESTORED_URI, 'Restored copy');
const referenceDb = open(process.env.REFERENCE_URI, 'Reference');

const restored = inventory(restoredDb);
const reference = inventory(referenceDb);
const names = [...new Set([...Object.keys(restored), ...Object.keys(reference)])].sort();

const total = { docs: 0, indexes: 0, same: 0, changed: 0, added: 0, gone: 0, unexplained: 0 };
const since = (doc) => dumpedAt && doc.newest >= dumpedAt.getTime() - 60_000;

for (const name of names) {
  const a = restored[name];
  const b = reference[name];
  if (!a) {
    print(`"${name}" is not in the backup (${b.docs.size} documents now)`);
    const allNew = [...b.docs.values()].every(since);
    if (strict || !allNew) problems.push(`collection ${name} is missing`);
    continue;
  }
  total.docs += a.docs.size;
  total.indexes += a.indexes.length;
  if (!b) {
    print(`"${name}" is only in the backup (${a.docs.size} documents)`);
    if (strict) problems.push(`collection ${name} is only in the backup`);
    continue;
  }
  if (a.type !== b.type || a.options !== b.options) problems.push(`options of ${name} differ`);
  const missingIndexes = b.indexes.filter((index) => !a.indexes.includes(index)).length;
  const extraIndexes = a.indexes.filter((index) => !b.indexes.includes(index)).length;
  if (missingIndexes || extraIndexes) {
    // A deploy after the dump can add an index, so this is only a failure when nothing moved.
    print(`"${name}": ${missingIndexes} index(es) not in the backup, ${extraIndexes} only in the backup`);
    if (strict) problems.push(`indexes of ${name} differ`);
  }

  const row = { same: 0, changed: 0, added: 0, gone: 0, unexplained: 0 };
  for (const [id, doc] of b.docs) {
    const old = a.docs.get(id);
    if (old && old.hash === doc.hash) row.same += 1;
    else {
      row[old ? 'changed' : 'added'] += 1;
      if (!since(doc)) row.unexplained += 1;
    }
  }
  for (const id of a.docs.keys()) if (!b.docs.has(id)) row.gone += 1;
  for (const key of Object.keys(row)) total[key] += row[key];
  const differs = row.changed || row.added || row.gone;
  // Ordinary changes since the dump are only counted in the totals below.
  if (row.unexplained || row.gone || (strict && differs)) {
    print(
      `"${name}": changed or new without a later date: ${row.unexplained}, ` +
        `gone: ${row.gone}${b.expires ? ' (this collection deletes old entries by itself)' : ''}`,
    );
  }
  if (strict && differs) problems.push(`${name} differs`);
}

checkFiles(restoredDb, Object.keys(restored));

if (!Object.keys(restored).some((name) => name.endsWith('.files'))) print('No uploaded files in the backup');
print(`Collections: ${Object.keys(restored).length} in the backup, ${Object.keys(reference).length} in the reference`);
print(`Documents in the backup: ${total.docs}, indexes: ${total.indexes}`);
print(
  `Byte for byte the same: ${total.same}, changed since: ${total.changed}, new since: ${total.added}, ` +
    `gone since: ${total.gone}, without a later date: ${total.unexplained}`,
);
if (!total.docs) problems.push('the backup is empty');
print(problems.length ? `RESULT: PROBLEM: ${[...new Set(problems)].join('; ')}` : 'RESULT: OK');
quit(problems.length ? 1 : 0);
