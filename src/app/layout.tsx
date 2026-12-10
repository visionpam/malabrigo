import type { Metadata, Viewport } from "next";
import { Nunito_Sans, Quicksand } from "next/font/google";
import { cookies } from "next/headers";
import { AppShell } from "@/components/app-shell";
import { PwaRegistration } from "@/components/pwa-registration";
import { ServiceUnavailable } from "@/components/service-unavailable";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { PROJECT_NAME } from "@/lib/project-name";
import "./globals.css";

const nunitoSans = Nunito_Sans({ subsets: ["latin"], variable: "--font-body" });
const quicksand = Quicksand({ subsets: ["latin"], variable: "--font-heading" });

export const metadata: Metadata = {
  title: PROJECT_NAME,
  description: `Plataforma de gestión para socios de ${PROJECT_NAME}`,
  applicationName: PROJECT_NAME,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: PROJECT_NAME,
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#031522",
  colorScheme: "light dark",
  viewportFit: "cover",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  let user: Awaited<ReturnType<typeof getCurrentUser>>;
  try {
    user = await getCurrentUser();
    // Los visitantes sin sesión también deben ver el aviso si la base está caída.
    // Se omite durante el build, cuando no hay una base de ejecución disponible.
    if (!cookieStore.has("malabrigo_session") && process.env.NEXT_PHASE !== "phase-production-build") {
      await db.$queryRaw`SELECT 1`;
    }
  } catch (error) {
    console.error("No se pudo cargar la aplicación", error);
    return <html lang="es"><body style={{ margin: 0 }}><ServiceUnavailable /></body></html>;
  }
  const savedPortalView = cookieStore.get("malabrigo_portal_view")?.value;
  const theme = cookieStore.get("malabrigo_theme")?.value === "light" ? "light" : "dark";
  const portalViewPreference: "AMBASSADOR" | "INVESTOR" | null = savedPortalView === "AMBASSADOR" || savedPortalView === "INVESTOR" ? savedPortalView : null;
  const shellUser = user ? {
    displayName: user.displayName,
    roles: user.roles.map((entry) => entry.role.code),
    permissions: user.permissions.map((entry) => entry.permission.code),
    hasAmbassadorProfile: Boolean(user.member?.ambassadorProfile),
    hasInvestorProfile: Boolean(user.member?.investorProfile),
    portalViewPreference,
  } : null;
  const [pqrsUnreadCount, investorProjects] = await Promise.all([
    user && (user.member?.ambassadorProfile || user.member?.investorProfile)
      ? db.pqrsCase.count({ where: { ownerId: user.id, lastAdminReplyAt: { not: null }, OR: [{ memberSeenAt: null }, { memberSeenAt: { lt: db.pqrsCase.fields.lastAdminReplyAt } }] } })
      : Promise.resolve(0),
    shellUser?.hasInvestorProfile
      ? db.constructionProject.findMany({ where: { active: true }, distinct: ["developmentName"], orderBy: { developmentName: "asc" }, select: { developmentName: true } })
      : Promise.resolve([]),
  ]);
  return (
    <html lang="es" data-theme={theme} suppressHydrationWarning>
      <body className={`${nunitoSans.variable} ${quicksand.variable}`}>
        <PwaRegistration />
        <AppShell user={shellUser} initialTheme={theme} pqrsUnreadCount={pqrsUnreadCount} investorProjects={investorProjects.map((project) => project.developmentName)}>{children}</AppShell>
      </body>
    </html>
  );
}
