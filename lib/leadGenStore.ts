import crypto from 'crypto';
import type { Model } from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import {
  LeadGenProspectModel,
  LeadGenDailyLogModel,
  LeadGenClientModel,
  LeadGenTimeLogModel,
  LeadGenTeamTaskModel,
  LeadGenDeliveryItemModel,
  LeadGenInvoiceModel,
  LeadGenExpenseModel,
  LeadGenSettingsModel,
} from '@/models/leadGen';
import {
  DatabaseState,
  Prospect,
  DailyLog,
  Client,
  TimeLog,
  TeamTask,
  DeliveryItem,
  Invoice,
  Expense,
  SystemSettings,
} from '@/types/leadGen';
import { recordSteps } from '@/lib/leadGen/steps';
import initialData from '@/data/leadGenInitialData.json';

/**
 * Lead Gen data store.
 *
 * MongoDB is the single source of truth. The previous local JSON file fallback
 * (data/leadGenDb.json) was removed: on read-only or ephemeral hosting it either
 * failed or silently split data between the file and the database. Database
 * errors now propagate to the API route, which returns a 500.
 */

function cloneInitialData(): DatabaseState {
  return JSON.parse(JSON.stringify(initialData)) as DatabaseState;
}

/**
 * Generates a collision-resistant id that keeps the existing human-readable prefix.
 * The old `${prefix}${last 4 digits of Date.now()}` scheme collided every 10 seconds,
 * which broke bulk imports against the unique `id` index.
 */
function generateId(prefix: string): string {
  return `${prefix}${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

type AnyModel = Model<any>;

async function createDoc<T extends { id: string }>(
  model: AnyModel,
  prefix: string,
  data: Omit<T, 'id'> & { id?: string }
): Promise<T> {
  await connectToDatabase();
  const doc = { ...data, id: data.id || generateId(prefix) };
  const created = await model.create(doc);
  return created.toObject() as unknown as T;
}

async function updateDoc<T>(model: AnyModel, id: string, data: Partial<T>): Promise<T | null> {
  await connectToDatabase();
  const updated = await model.findOneAndUpdate({ id }, { $set: data }, { new: true }).lean();
  return (updated as unknown as T) || null;
}

async function deleteDoc(model: AnyModel, id: string): Promise<boolean> {
  await connectToDatabase();
  const res = await model.deleteOne({ id });
  return res.deletedCount > 0;
}

async function insertStateIntoMongo(state: DatabaseState): Promise<void> {
  await Promise.all([
    state.prospects.length > 0 ? LeadGenProspectModel.insertMany(state.prospects) : Promise.resolve(),
    state.dailyLogs.length > 0 ? LeadGenDailyLogModel.insertMany(state.dailyLogs) : Promise.resolve(),
    state.clients.length > 0 ? LeadGenClientModel.insertMany(state.clients) : Promise.resolve(),
    state.timeLogs.length > 0 ? LeadGenTimeLogModel.insertMany(state.timeLogs) : Promise.resolve(),
    state.teamTasks.length > 0 ? LeadGenTeamTaskModel.insertMany(state.teamTasks) : Promise.resolve(),
    state.deliveryCalendar.length > 0 ? LeadGenDeliveryItemModel.insertMany(state.deliveryCalendar) : Promise.resolve(),
    state.invoices.length > 0 ? LeadGenInvoiceModel.insertMany(state.invoices) : Promise.resolve(),
    state.expenses.length > 0 ? LeadGenExpenseModel.insertMany(state.expenses) : Promise.resolve(),
    LeadGenSettingsModel.create(state.settings),
  ]);
}

async function wipeMongo(): Promise<void> {
  await Promise.all([
    LeadGenProspectModel.deleteMany({}),
    LeadGenDailyLogModel.deleteMany({}),
    LeadGenClientModel.deleteMany({}),
    LeadGenTimeLogModel.deleteMany({}),
    LeadGenTeamTaskModel.deleteMany({}),
    LeadGenDeliveryItemModel.deleteMany({}),
    LeadGenInvoiceModel.deleteMany({}),
    LeadGenExpenseModel.deleteMany({}),
    LeadGenSettingsModel.deleteMany({}),
  ]);
}

export async function getLeadGenFullState(): Promise<DatabaseState> {
  await connectToDatabase();
  const [
    prospects,
    dailyLogs,
    clients,
    timeLogs,
    teamTasks,
    deliveryCalendar,
    invoices,
    expenses,
    settingsDoc,
  ] = await Promise.all([
    LeadGenProspectModel.find().lean(),
    LeadGenDailyLogModel.find().lean(),
    LeadGenClientModel.find().lean(),
    LeadGenTimeLogModel.find().lean(),
    LeadGenTeamTaskModel.find().lean(),
    LeadGenDeliveryItemModel.find().lean(),
    LeadGenInvoiceModel.find().lean(),
    LeadGenExpenseModel.find().lean(),
    LeadGenSettingsModel.findOne().lean(),
  ]);

  // First run: MongoDB has no settings yet, so initialize it from the bundled template.
  if (!settingsDoc) {
    const defState = cloneInitialData();
    await insertStateIntoMongo(defState);
    return {
      ...defState,
      settings: { ...defState.settings, mongoConnected: true },
    };
  }

  return {
    settings: { ...(settingsDoc as unknown as SystemSettings), mongoConnected: true },
    prospects: (prospects as unknown as Prospect[]) || [],
    dailyLogs: (dailyLogs as unknown as DailyLog[]) || [],
    clients: (clients as unknown as Client[]) || [],
    timeLogs: (timeLogs as unknown as TimeLog[]) || [],
    teamTasks: (teamTasks as unknown as TeamTask[]) || [],
    deliveryCalendar: (deliveryCalendar as unknown as DeliveryItem[]) || [],
    invoices: (invoices as unknown as Invoice[]) || [],
    expenses: (expenses as unknown as Expense[]) || [],
  };
}

export async function saveLeadGenFullState(state: DatabaseState): Promise<void> {
  await connectToDatabase();
  await wipeMongo();
  await insertStateIntoMongo(state);
}

// ================= PROSPECTS =================
export async function getProspects(): Promise<Prospect[]> {
  return (await getLeadGenFullState()).prospects;
}
export function createProspect(data: Omit<Prospect, 'id'> & { id?: string }): Promise<Prospect> {
  return createDoc<Prospect>(LeadGenProspectModel, 'P', data);
}
/**
 * Saves a change to a prospect and records which steps it reached, once each. `today` is the day where
 * the user is. With `undo`, the steps in `data` are put back as they were before the change being undone.
 */
export async function updateProspect(
  id: string,
  { steps, replySynced: _ownedByOutreach, ...data }: Partial<Prospect>,
  { today = new Date().toISOString().slice(0, 10), undo = false }: { today?: string; undo?: boolean } = {}
): Promise<Prospect | null> {
  if (undo) return updateDoc<Prospect>(LeadGenProspectModel, id, { ...data, steps: steps || {} });
  if (data.status === undefined && data.replyTag === undefined) {
    return updateDoc<Prospect>(LeadGenProspectModel, id, data);
  }
  await connectToDatabase();
  const before = (await LeadGenProspectModel.findOne({ id }).lean()) as Prospect | null;
  if (!before) return null;
  const reached = recordSteps(before, data, today);
  return updateDoc<Prospect>(LeadGenProspectModel, id, reached ? { ...data, steps: reached } : data);
}
/** Sets the next follow-up of several prospects at once. An empty date clears it. */
export async function scheduleProspects(dates: { id: string; nextFollowUp: string }[]): Promise<number> {
  await connectToDatabase();
  const results = await Promise.all(
    dates.map(({ id, nextFollowUp }) => LeadGenProspectModel.updateOne({ id }, { $set: { nextFollowUp } }))
  );
  return results.reduce((n, r) => n + r.matchedCount, 0);
}
export function deleteProspect(id: string): Promise<boolean> {
  return deleteDoc(LeadGenProspectModel, id);
}

// ================= DAILY LOGS =================
export async function getDailyLogs(): Promise<DailyLog[]> {
  return (await getLeadGenFullState()).dailyLogs;
}
export function createDailyLog(data: Omit<DailyLog, 'id'> & { id?: string }): Promise<DailyLog> {
  return createDoc<DailyLog>(LeadGenDailyLogModel, 'DL', data);
}
export function updateDailyLog(id: string, data: Partial<DailyLog>): Promise<DailyLog | null> {
  return updateDoc<DailyLog>(LeadGenDailyLogModel, id, data);
}
export function deleteDailyLog(id: string): Promise<boolean> {
  return deleteDoc(LeadGenDailyLogModel, id);
}

// ================= CLIENTS =================
export async function getClients(): Promise<Client[]> {
  return (await getLeadGenFullState()).clients;
}
export function createClient(data: Omit<Client, 'id'> & { id?: string }): Promise<Client> {
  return createDoc<Client>(LeadGenClientModel, 'C', data);
}
export function updateClient(id: string, data: Partial<Client>): Promise<Client | null> {
  return updateDoc<Client>(LeadGenClientModel, id, data);
}
export function deleteClient(id: string): Promise<boolean> {
  return deleteDoc(LeadGenClientModel, id);
}

// ================= TIME LOGS =================
export async function getTimeLogs(): Promise<TimeLog[]> {
  return (await getLeadGenFullState()).timeLogs;
}
export function createTimeLog(data: Omit<TimeLog, 'id'> & { id?: string }): Promise<TimeLog> {
  return createDoc<TimeLog>(LeadGenTimeLogModel, 'TL', data);
}
export function updateTimeLog(id: string, data: Partial<TimeLog>): Promise<TimeLog | null> {
  return updateDoc<TimeLog>(LeadGenTimeLogModel, id, data);
}
export function deleteTimeLog(id: string): Promise<boolean> {
  return deleteDoc(LeadGenTimeLogModel, id);
}

// ================= TEAM TASKS =================
export async function getTeamTasks(): Promise<TeamTask[]> {
  return (await getLeadGenFullState()).teamTasks;
}
export function createTeamTask(data: Omit<TeamTask, 'id'> & { id?: string }): Promise<TeamTask> {
  return createDoc<TeamTask>(LeadGenTeamTaskModel, 'T', data);
}
export function updateTeamTask(id: string, data: Partial<TeamTask>): Promise<TeamTask | null> {
  return updateDoc<TeamTask>(LeadGenTeamTaskModel, id, data);
}
export function deleteTeamTask(id: string): Promise<boolean> {
  return deleteDoc(LeadGenTeamTaskModel, id);
}

// ================= DELIVERY CALENDAR =================
export async function getDeliveryCalendar(): Promise<DeliveryItem[]> {
  return (await getLeadGenFullState()).deliveryCalendar;
}
export function createDeliveryItem(data: Omit<DeliveryItem, 'id'> & { id?: string }): Promise<DeliveryItem> {
  return createDoc<DeliveryItem>(LeadGenDeliveryItemModel, 'DC', data);
}
export function updateDeliveryItem(id: string, data: Partial<DeliveryItem>): Promise<DeliveryItem | null> {
  return updateDoc<DeliveryItem>(LeadGenDeliveryItemModel, id, data);
}
export function deleteDeliveryItem(id: string): Promise<boolean> {
  return deleteDoc(LeadGenDeliveryItemModel, id);
}

// ================= INVOICES =================
export async function getInvoices(): Promise<Invoice[]> {
  return (await getLeadGenFullState()).invoices;
}
export function createInvoice(data: Omit<Invoice, 'id'> & { id?: string }): Promise<Invoice> {
  return createDoc<Invoice>(LeadGenInvoiceModel, 'INV-', data);
}
export function updateInvoice(id: string, data: Partial<Invoice>): Promise<Invoice | null> {
  return updateDoc<Invoice>(LeadGenInvoiceModel, id, data);
}
export function deleteInvoice(id: string): Promise<boolean> {
  return deleteDoc(LeadGenInvoiceModel, id);
}

// ================= EXPENSES =================
export async function getExpenses(): Promise<Expense[]> {
  return (await getLeadGenFullState()).expenses;
}
export function createExpense(data: Omit<Expense, 'id'> & { id?: string }): Promise<Expense> {
  return createDoc<Expense>(LeadGenExpenseModel, 'EXP', data);
}
export function updateExpense(id: string, data: Partial<Expense>): Promise<Expense | null> {
  return updateDoc<Expense>(LeadGenExpenseModel, id, data);
}
export function deleteExpense(id: string): Promise<boolean> {
  return deleteDoc(LeadGenExpenseModel, id);
}

// ================= SETTINGS =================
export async function getSettings(): Promise<SystemSettings> {
  return (await getLeadGenFullState()).settings;
}

export async function updateSettings(data: Partial<SystemSettings>): Promise<SystemSettings> {
  await connectToDatabase();
  const updated = await LeadGenSettingsModel.findOneAndUpdate(
    {},
    { $set: data },
    { new: true, upsert: true }
  ).lean();
  return updated as unknown as SystemSettings;
}

// ================= SEED & RESET =================
// forceMongoSync is kept for API compatibility; MongoDB is now the only store.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function seedDatabase(forceMongoSync = true): Promise<{ success: boolean; message: string }> {
  try {
    await connectToDatabase();
    await wipeMongo();
    await insertStateIntoMongo(cloneInitialData());
    return { success: true, message: 'Database reset to clean state successfully!' };
  } catch (err) {
    return { success: false, message: `MongoDB error: ${(err as Error).message}` };
  }
}
