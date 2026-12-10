import "server-only";
import { db } from "@/lib/db";

export async function getAmbassadorNetwork(ambassadorId: string) {
  const seen = new Set<string>();
  const levels: { level: number; people: { memberId: string; memberCode: string; name: string; document: string; status: string; profile: string; memberType: "Inversionista" | "Embajador" | "Mixto"; sales: number; volume: number; programs: string[]; createdAt: Date }[] }[] = [];
  const [descendants, directInvestors] = await Promise.all([db.$queryRaw<{ id: string; level: number }[]>`
    WITH RECURSIVE tree AS (
      SELECT id, 0 AS level FROM ambassador_profiles WHERE id = ${ambassadorId}::uuid
      UNION ALL
      SELECT child.id, tree.level + 1
      FROM ambassador_profiles child JOIN tree ON child.sponsor_id = tree.id
      WHERE tree.level < 8
    )
    SELECT id, level FROM tree
  `, db.investorProfile.findMany({ where: { sponsorId: ambassadorId }, include: { member: { include: { sales: { where: { status: { not: "CANCELLED" } }, select: { totalPrice: true, program: { select: { name: true } } } }, ambassadorProfile: true } } } })]);
  const levelBySponsor = new Map(descendants.map((item) => [item.id, item.level]));
  const descendantIds = descendants.filter((item) => item.level > 0).map((item) => item.id);
  const sponsorIds = descendants.filter((item) => item.level > 0 && item.level < 8).map((item) => item.id);
  const [ambassadors, indirectInvestors] = descendantIds.length ? await Promise.all([
    db.ambassadorProfile.findMany({ where: { id: { in: descendantIds } }, include: { member: { include: { sales: { where: { status: { not: "CANCELLED" } }, select: { totalPrice: true, program: { select: { name: true } } } }, investorProfile: true } } } }),
    db.investorProfile.findMany({ where: { sponsorId: { in: sponsorIds } }, include: { member: { include: { sales: { where: { status: { not: "CANCELLED" } }, select: { totalPrice: true, program: { select: { name: true } } } }, ambassadorProfile: true } } } }),
  ]) : [[], []];
  const investors = [...directInvestors, ...indirectInvestors];
  const maximumLevel = Math.max(1, ...descendants.map((item) => item.level), ...investors.map((item) => (levelBySponsor.get(item.sponsorId ?? "") ?? 0) + 1));
  for (let level = 1; level <= maximumLevel; level++) {
    const people: (typeof levels)[number]["people"] = [];
    for (const entry of [...ambassadors.filter((item) => levelBySponsor.get(item.id) === level).map((item) => ({ member: item.member, status: item.member.investorProfile?.networkApprovalStatus === "PENDING" ? "PENDING" : item.status, createdAt: item.affiliatedAt, memberType: item.member.investorProfile ? "Mixto" as const : "Embajador" as const })), ...investors.filter((item) => (levelBySponsor.get(item.sponsorId ?? "") ?? 0) + 1 === level).map((item) => ({ member: item.member, status: item.networkApprovalStatus, createdAt: item.createdAt, memberType: item.member.ambassadorProfile ? "Mixto" as const : "Inversionista" as const }))]) {
      if (seen.has(entry.member.id)) continue; seen.add(entry.member.id);
      people.push({ memberId: entry.member.id, memberCode: entry.member.memberCode, name: `${entry.member.firstName} ${entry.member.lastName}`, document: `${entry.member.documentType} ${entry.member.documentNumber}`, status: entry.status, profile: entry.memberType === "Mixto" ? "Embajador e inversionista" : entry.memberType, memberType: entry.memberType, sales: entry.member.sales.length, volume: entry.member.sales.reduce((sum, sale) => sum + Number(sale.totalPrice), 0), programs: [...new Set(entry.member.sales.map((sale) => sale.program.name))], createdAt: entry.createdAt });
    }
    levels.push({ level, people });
  }
  return levels;
}
