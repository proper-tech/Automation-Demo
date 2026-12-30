// A made-up branch, so a broker or an admin can see the branch page filled in while their samples are loaded
// (lib/samples.ts). It is worked out on the spot and never stored: there are no sample accounts to sign in with,
// and nothing here can reach a real branch's numbers.
import type { BranchAgent, branchReport } from "./branches";
import { NOTHING, type Numbers } from "./branchScore";
import { monthsBack } from "./kpi";
import { localDay } from "./period";

type Report = Awaited<ReturnType<typeof branchReport>>;
type Person = {
  name: string;
  // One number for each of the last six months, oldest first. The last is what this month reaches by its end.
  deals: number[]; viewings: number[]; listings: number[]; shares: number[]; clients: number[];
  perDeal: number; // commission from one deal, in million tögrög
  active: number; quietDays: number; shareDays: number; lateCalls: number; openViewings: number;
};

const PEOPLE: Person[] = [
  { name: "Анударь", perDeal: 7.2, deals: [1, 2, 2, 3, 2, 3], viewings: [9, 11, 12, 14, 13, 16], listings: [4, 5, 5, 6, 5, 7], shares: [35, 42, 48, 55, 50, 62], clients: [8, 10, 9, 12, 11, 14], active: 5, quietDays: 0, shareDays: 0, lateCalls: 0, openViewings: 0 },
  { name: "Тэмүүжин", perDeal: 8.6, deals: [2, 2, 3, 2, 3, 2], viewings: [12, 13, 15, 12, 15, 11], listings: [5, 6, 6, 5, 6, 4], shares: [40, 45, 52, 47, 58, 36], clients: [9, 11, 12, 10, 13, 9], active: 4, quietDays: 1, shareDays: 2, lateCalls: 2, openViewings: 0 },
  { name: "Номин-Эрдэнэ", perDeal: 6.4, deals: [0, 1, 1, 1, 2, 2], viewings: [4, 6, 7, 9, 10, 13], listings: [2, 3, 4, 4, 5, 6], shares: [15, 22, 28, 35, 41, 50], clients: [4, 6, 7, 8, 9, 12], active: 4, quietDays: 0, shareDays: 1, lateCalls: 0, openViewings: 1 },
  { name: "Ганзориг", perDeal: 9.1, deals: [1, 1, 0, 2, 1, 1], viewings: [7, 8, 6, 10, 8, 7], listings: [3, 4, 3, 5, 4, 3], shares: [25, 30, 21, 38, 27, 20], clients: [6, 7, 5, 8, 7, 6], active: 3, quietDays: 2, shareDays: 9, lateCalls: 1, openViewings: 0 },
  { name: "Солонго", perDeal: 5.8, deals: [1, 1, 1, 0, 1, 1], viewings: [6, 7, 8, 5, 7, 8], listings: [3, 3, 4, 2, 3, 4], shares: [20, 24, 30, 18, 26, 31], clients: [5, 6, 7, 4, 6, 7], active: 3, quietDays: 1, shareDays: 1, lateCalls: 0, openViewings: 0 },
  { name: "Бат-Эрдэнэ", perDeal: 6.9, deals: [2, 1, 1, 1, 0, 0], viewings: [11, 9, 7, 5, 3, 1], listings: [5, 4, 3, 2, 1, 1], shares: [44, 33, 25, 16, 8, 3], clients: [9, 7, 5, 4, 2, 1], active: 2, quietDays: 12, shareDays: 15, lateCalls: 4, openViewings: 2 },
];
const HOMES = [
  { district: "Хан-Уул", address: "Зайсан", rooms: 3, areaSqm: 92, price: 420e6 },
  { district: "Сүхбаатар", address: "1-р хороо", rooms: 2, areaSqm: 61, price: 318e6 },
  { district: "Баянзүрх", address: "13-р хороолол", rooms: 2, areaSqm: 54, price: 1.9e6, rent: true },
  { district: "Баянгол", address: "10-р хороолол", rooms: 1, areaSqm: 36, price: 158e6 },
  { district: "Хан-Уул", address: "Яармаг", rooms: 4, areaSqm: 128, price: 465e6 },
  { district: "Чингэлтэй", address: "5-р хороо", rooms: 2, areaSqm: 58, price: 262e6 },
  { district: "Сонгинохайрхан", address: "1-р хороолол", rooms: 3, areaSqm: 74, price: 215e6 },
];

export function sampleReport(tz: number): Report {
  const today = localDay(Date.now(), tz);
  const months = monthsBack(today.slice(0, 7), 6);
  // How much of the month has passed. Never below a third, so the page isn't empty on the first days.
  const passed = Math.min(1, Math.max(1 / 3, Number(today.slice(8)) / 30));

  const listings: Report["listings"] = [];
  const agents = PEOPLE.map((p, i): BranchAgent => {
    const id = `demo-agent-${i + 1}`;
    const month = (m: number, share: number): Numbers => {
      const part = (n: number) => Math.round(n * share);
      return {
        ...NOTHING, deals: part(p.deals[m]), commission: part(p.deals[m]) * p.perDeal * 1e6,
        viewings: part(p.viewings[m]), listings: part(p.listings[m]), shares: part(p.shares[m]), clients: part(p.clients[m]),
      };
    };
    for (let n = 0; n < p.active; n++) {
      const { rent, ...h } = HOMES[(i * 2 + n) % HOMES.length];
      listings.push({
        ...h, id: `demo-branch-${i + 1}-${n + 1}`, agentId: id, agentName: p.name, title: `${h.district}, ${h.rooms} өрөө байр (жишээ)`,
        dealType: rent ? "rent" : "sale", currency: "MNT",
      });
    }
    return {
      id, name: p.name, phone: `0000001${i + 1}`, // can't be called: no Mongolian number starts with 0
      activeListings: p.active, quietDays: p.quietDays, shareDays: p.shareDays, lateCalls: p.lateCalls, openViewings: p.openViewings,
      months: months.map((_, m) => month(m, m === 5 ? passed : 1)),
      lastMonthSoFar: month(4, passed),
    };
  });
  return { name: "Жишээ салбар", today, months, agents, listings };
}
