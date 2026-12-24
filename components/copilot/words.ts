import type { Lang } from '@/lib/copilot/types';

/** Every word of the Copilot's own screen, English and Bangla next to each other. */
const WORDS = {
  hello: ['Hello', 'হ্যালো'],
  intro: ['Ask about leads, tasks, projects, money or time. I show it from the ERP, and I can do things for you after you press the button.', 'লিড, টাস্ক, প্রজেক্ট, টাকা বা সময় নিয়ে জিজ্ঞেস করুন। ERP থেকে দেখিয়ে দেব, আর আপনি বাটন চাপলে কাজও করে দেব।'],
  introRead: ['Ask about leads, tasks, projects or time. I show it from the ERP.', 'লিড, টাস্ক, প্রজেক্ট বা সময় নিয়ে জিজ্ঞেস করুন। ERP থেকে দেখিয়ে দেব।'],
  ready: ['Answered by the ERP itself, without AI', 'সরাসরি ERP থেকে, AI ছাড়াই'],
  tryAlso: ['Or write it in your own words', 'অথবা নিজের মতো লিখুন'],
  placeholder: ['Ask, or say what to do…', 'জিজ্ঞেস করুন, বা কী করতে হবে বলুন…'],
  placeholderCards: ['Write a question…', 'প্রশ্ন লিখুন…'],
  send: ['Send', 'পাঠান'],
  stop: ['Stop', 'থামান'],
  thinking: ['Thinking', 'ভাবছি'],
  writing: ['Writing', 'লিখছি'],
  looked: ['From', 'তথ্য এসেছে'],
  stopped: ['Stopped.', 'থামানো হয়েছে।'],
  offline: ['No connection. Please try again.', 'সংযোগ পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।'],
  retry: ['Try again', 'আবার চেষ্টা'],
  copy: ['Copy', 'কপি'],
  copied: ['Copied', 'কপি হয়েছে'],
  openMail: ['Open in mail', 'মেইলে খুলুন'],
  draft: ['Draft', 'ড্রাফট'],
  newChat: ['New chat', 'নতুন চ্যাট'],
  history: ['Earlier chats', 'আগের চ্যাট'],
  noHistory: ['No earlier chats yet.', 'আগের কোনো চ্যাট নেই।'],
  keeps: ['Only you see these. Kept for 90 days.', 'এগুলো শুধু আপনি দেখেন। 90 দিন থাকে।'],
  remove: ['Delete', 'মুছুন'],
  reallyRemove: ['Delete it?', 'মুছে ফেলব?'],
  wide: ['Make it bigger', 'বড় করুন'],
  narrow: ['Make it smaller', 'ছোট করুন'],
  close: ['Close', 'বন্ধ করুন'],
  back: ['Back', 'ফিরে যান'],
  language: ['বাংলায় দেখুন', 'Switch to English'],
  leftToday: ['left today', 'বার বাকি আজ'],
  opening: ['Opening', 'খুলছি'],
  cardsOnly: ['ready questions only', 'শুধু তৈরি প্রশ্নগুলো চলবে'],
  seeAll: ['See all', 'সব দেখুন'],
  open: ['Open', 'খুলুন'],
  of: ['of', '/'],
  more: ['more', 'আরও'],
  profile: ['LinkedIn', 'LinkedIn'],
  cancel: ['No', 'না'],
  undo: ['Undo', 'আগের মতো করুন'],
  before: ['was', 'ছিল'],
  cancelled: ['Not done.', 'করা হয়নি।'],
  expired: ['This card is too old. Ask again.', 'কার্ডটা পুরোনো হয়ে গেছে। আবার বলুন।'],
  failed: ['It did not work.', 'কাজটা হয়নি।'],
  timer: ['Work timer', 'কাজের টাইমার'],
  start: ['Start timer', 'টাইমার চালু করুন'],
  pause: ['Pause', 'থামান'],
  resume: ['Go on', 'আবার চালু করুন'],
  stopTimer: ['Stop and save', 'বন্ধ করে সেভ করুন'],
  running: ['Running', 'চলছে'],
  paused: ['Paused', 'থামানো আছে'],
  noTimer: ['No timer is running now.', 'এখন কোনো টাইমার চলছে না।'],
  otherTimer: ['Another timer is running. Stop it first.', 'আরেকটা টাইমার চলছে। আগে সেটা বন্ধ করুন।'],
  needsScreen: ['The browser asks you to share the whole screen for the screenshots.', 'স্ক্রিনশটের জন্য ব্রাউজার পুরো স্ক্রিন শেয়ার করতে বলবে।'],
  noScreen: ['Start it in Chrome or Edge on a computer.', 'কম্পিউটারের Chrome বা Edge থেকে চালু করুন।'],
  chart: ['Chart', 'চার্ট'],
  table: ['Table', 'টেবিল'],
  done: ['Done', 'শেষ'],
} satisfies Record<string, [string, string]>;

export type Word = keyof typeof WORDS;
export type Words = (word: Word) => string;
export const wordsIn = (lang: Lang): Words => (word) => WORDS[word][lang === 'bn' ? 1 : 0];

/** Things to write, for the empty chat. They fill the box and can still be changed. */
export const EXAMPLES: Record<Lang, { act: string[]; read: string[] }> = {
  en: {
    act: ['Add a task for tomorrow: ', 'Move the late follow-ups to tomorrow', 'Write a follow-up message for '],
    read: ['Compare this month with last month', 'Which project is most at risk, and why?'],
  },
  bn: {
    act: ['কালকের জন্য একটা টাস্ক যোগ করো: ', 'দেরি হওয়া follow-up গুলো কালকে নিয়ে যাও', 'একটা follow-up মেসেজ লেখো, লিড: '],
    read: ['এই মাস আর গত মাসের তুলনা করো', 'কোন প্রজেক্ট সবচেয়ে ঝুঁকিতে, কেন?'],
  },
};
