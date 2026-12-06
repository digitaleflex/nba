import { getServerSession } from "@nba/lib/get-session"
import { prisma } from "@nba/lib/db"
import { Page, PageHeader } from "@nba/design-system"
import { DeveloperConsole } from "./console"

export const dynamic = "force-dynamic"

export default async function DeveloperPage() {
  const session = await getServerSession()

  let isSuperAdmin = false
  if (session?.user) {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: { select: { name: true } } },
    })
    isSuperAdmin = user?.role.name === "SUPER_ADMIN"
  }

  if (!isSuperAdmin) {
    return (
      <Page gap={6} maxWidth="6xl">
        <PageHeader
          title="Console développeur"
          description="La console de développement est réservée au SUPER_ADMIN."
        />
      </Page>
    )
  }

  return <DeveloperConsole />
}
