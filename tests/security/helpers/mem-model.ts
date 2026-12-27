/**
 * Minimal in-memory stand-in for Mongoose models, for tests that must not touch a database.
 * Supports only the query/update operators the outreach code uses.
 */
import crypto from 'crypto';

// ============================================================================
// Minimal in-memory Mongoose stand-in (only the operators these modules use)
// ============================================================================
export type Doc = Record<string, any>;

const getPath = (o: any, path: string) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), o);
const setPath = (o: any, path: string, value: any) => {
  const keys = path.split('.');
  let cur = o;
  keys.slice(0, -1).forEach((k) => (cur = cur[k] ??= {}));
  cur[keys[keys.length - 1]] = value;
};
const cmp = (a: any) => (a instanceof Date ? a.getTime() : a);
const same = (a: any, b: any) => String(cmp(a)) === String(cmp(b));

function matchValue(value: any, cond: any): boolean {
  if (cond !== null && typeof cond === 'object' && !(cond instanceof Date) && !Array.isArray(cond)) {
    return Object.entries(cond).every(([op, arg]: [string, any]) => {
      switch (op) {
        case '$in':
          return Array.isArray(value) ? value.some((v) => arg.some((a: any) => same(v, a))) : arg.some((a: any) => same(value, a));
        case '$ne':
          return !same(value, arg);
        case '$lte':
          return value != null && cmp(value) <= cmp(arg);
        case '$gt':
          return value != null && cmp(value) > cmp(arg);
        case '$gte':
          return value != null && cmp(value) >= cmp(arg);
        case '$exists':
          return arg ? value !== undefined : value === undefined;
        case '$regex':
          return new RegExp(arg).test(String(value ?? ''));
        default:
          throw new Error(`Unsupported operator ${op}`);
      }
    });
  }
  if (cond === null) return value === null || value === undefined;
  if (Array.isArray(value)) return value.some((v) => same(v, cond));
  return same(value, cond);
}

function matches(doc: Doc, filter: Doc): boolean {
  return Object.entries(filter || {}).every(([key, cond]) => {
    if (key === '$or') return (cond as Doc[]).some((f) => matches(doc, f));
    if (key === '$and') return (cond as Doc[]).every((f) => matches(doc, f));
    if (key === '$expr') {
      const [op, [a, b]] = Object.entries(cond as Doc)[0] as [string, [string, string]];
      const va = getPath(doc, a.slice(1));
      const vb = getPath(doc, b.slice(1));
      if (op === '$lt') return va < vb;
      throw new Error(`Unsupported $expr ${op}`);
    }
    return matchValue(getPath(doc, key), cond);
  });
}

function applyUpdate(doc: Doc, update: Doc, inserting: boolean) {
  for (const [op, fields] of Object.entries(update)) {
    if (op === '$set' || (op === '$setOnInsert' && inserting)) {
      Object.entries(fields as Doc).forEach(([k, v]) => setPath(doc, k, v));
    } else if (op === '$inc') {
      Object.entries(fields as Doc).forEach(([k, v]) => setPath(doc, k, (getPath(doc, k) || 0) + (v as number)));
    } else if (op === '$unset') {
      Object.keys(fields as Doc).forEach((k) => setPath(doc, k, undefined));
    } else if (op === '$addToSet') {
      Object.entries(fields as Doc).forEach(([k, v]) => {
        const had = getPath(doc, k) || [];
        if (!had.some((x: any) => same(x, v))) setPath(doc, k, [...had, v]);
      });
    } else if (op !== '$setOnInsert') {
      throw new Error(`Unsupported update ${op}`);
    }
  }
}

function chain(resultFn: () => Doc[], single = false) {
  let rows: Doc[] | null = null;
  let sortSpec: Doc | null = null;
  let limitN: number | null = null;
  const run = () => {
    rows = resultFn();
    if (sortSpec) {
      const entries = Object.entries(sortSpec);
      rows.sort((a, b) => {
        for (const [k, dir] of entries) {
          const va = cmp(getPath(a, k)) ?? 0;
          const vb = cmp(getPath(b, k)) ?? 0;
          if (va < vb) return -1 * (dir as number);
          if (va > vb) return 1 * (dir as number);
        }
        return 0;
      });
    }
    if (limitN !== null) rows = rows.slice(0, limitN);
    return single ? rows[0] ?? null : rows;
  };
  const c: any = {
    sort: (s: Doc) => ((sortSpec = s), c),
    limit: (n: number) => ((limitN = n), c),
    select: () => c,
    lean: () => c,
    exec: async () => run(),
    then: (res: any, rej: any) => Promise.resolve().then(run).then(res, rej),
  };
  return c;
}

let idCounter = 0;
const newId = () => crypto.createHash('md5').update(String(++idCounter)).digest('hex').slice(0, 24);

export function memModel(model: any, name: string, opts: { unique?: string[] } = {}) {
  const store: Doc[] = [];
  // Like real Mongoose documents, callers get copies; save() writes the copy back.
  const copy = (raw: Doc) => {
    const c = structuredClone(raw);
    Object.defineProperty(c, 'save', {
      enumerable: false,
      configurable: true,
      value: async () => {
        const i = store.findIndex((d) => same(d._id, c._id));
        if (i >= 0) store[i] = structuredClone(c);
        return c;
      },
    });
    return c;
  };
  const findRaw = (filter: Doc) => store.filter((d) => matches(d, filter));
  const find = (filter: Doc) => findRaw(filter).map(copy);
  const insert = (data: Doc) => {
    if (opts.unique?.length && store.some((d) => opts.unique!.every((k) => same(d[k], data[k])))) {
      const err: any = new Error(`E11000 duplicate key (${name})`);
      err.code = 11000;
      throw err;
    }
    const doc = { _id: newId(), createdAt: new Date(), ...data };
    store.push(doc);
    return copy(doc);
  };

  model.find = (filter: Doc = {}) => chain(() => find(filter));
  model.findOne = (filter: Doc = {}) => chain(() => find(filter), true);
  model.findById = (id: string) => chain(() => find({ _id: id }), true);
  model.countDocuments = async (filter: Doc = {}) => find(filter).length;
  model.create = async (data: Doc) => insert(data);
  model.insertMany = async (rows: Doc[]) => rows.map(insert);
  model.updateOne = async (filter: Doc, update: Doc, o: Doc = {}) => {
    const doc = findRaw(filter)[0];
    if (doc) {
      applyUpdate(doc, update, false);
      return { matchedCount: 1, modifiedCount: 1 };
    }
    if (o.upsert) {
      const fresh: Doc = {};
      Object.entries(filter).forEach(([k, v]) => typeof v !== 'object' && (fresh[k] = v));
      applyUpdate(fresh, update, true);
      insert(fresh);
      return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
    }
    return { matchedCount: 0, modifiedCount: 0 };
  };
  model.updateMany = async (filter: Doc, update: Doc) => {
    const rows = findRaw(filter);
    rows.forEach((d) => applyUpdate(d, update, false));
    return { matchedCount: rows.length, modifiedCount: rows.length };
  };
  // Atomic in this single-threaded stand-in, like in MongoDB.
  model.findOneAndUpdate = (filter: Doc, update: Doc) => {
    const doc = findRaw(filter)[0];
    if (doc) applyUpdate(doc, update, false);
    const result: any = Promise.resolve(doc ? copy(doc) : null);
    result.lean = () => result;
    return result;
  };
  model.deleteMany = async (filter: Doc) => {
    const rows = findRaw(filter);
    rows.forEach((d) => store.splice(store.indexOf(d), 1));
    return { deletedCount: rows.length };
  };
  model.deleteOne = async (filter: Doc) => {
    const i = store.findIndex((d) => matches(d, filter));
    if (i >= 0) store.splice(i, 1);
    return { deletedCount: i >= 0 ? 1 : 0 };
  };
  return store;
}

