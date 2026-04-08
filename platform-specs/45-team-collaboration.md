# AGENT SPEC: Team Collaboration & Multi-Seat
**Agent Name:** team-collab-agent
**Reads:** existing platform UI + database schema + backend API
**Writes:** Team model, role permissions, invite system, collaborative editing indicators
**Depends On:** 09-backend-api.md, 10-database.md, 16-platform-ui-screens.md complete

---

## What This Builds

Multiple designers can work on the same game.
Studio plan includes 5 seats. Team members have role-based permissions.
Conflict prevention (not resolution) — simple lock-based editing.

---

## Step 1: Database Schema

Add to Prisma schema:

```prisma
model Team {
  id          String   @id @default(cuid())
  name        String
  ownerId     String
  plan        String   @default("STUDIO") // Only Studio plan has teams
  createdAt   DateTime @default(now())
  members     TeamMember[]
  projects    Project[]
}

model TeamMember {
  id        String   @id @default(cuid())
  teamId    String
  team      Team     @relation(fields: [teamId], references: [id], onDelete: Cascade)
  userId    String
  role      String   @default("editor")  // owner | admin | editor | viewer
  joinedAt  DateTime @default(now())
  invitedBy String

  @@unique([teamId, userId])
  @@index([userId])
}

model TeamInvite {
  id        String   @id @default(cuid())
  teamId    String
  email     String
  role      String   @default("editor")
  token     String   @unique @default(cuid())
  expiresAt DateTime
  usedAt    DateTime?
  invitedBy String
  createdAt DateTime @default(now())

  @@index([token])
  @@index([email])
}

/**
 * Prevents two editors from overwriting each other's level changes.
 * A lock is held for 5 minutes and refreshed while the editor is active.
 * If a lock expires, it's automatically released.
 */
model EditLock {
  id          String   @id @default(cuid())
  projectId   String
  resource    String   // "level-{N}" | "config" | "strings"
  lockedBy    String   // userId
  lockedAt    DateTime @default(now())
  expiresAt   DateTime // lockedAt + 5 minutes

  @@unique([projectId, resource])
  @@index([projectId])
}
```

Run: `npx prisma migrate dev --name add-teams`

---

## Step 2: Role Permission Matrix

Write `apps/api/src/middleware/teamPermissions.ts`:

```typescript
export type TeamRole = "owner" | "admin" | "editor" | "viewer";

export type Permission =
  | "view-game"
  | "edit-levels"
  | "edit-config"
  | "publish-content"
  | "manage-builds"
  | "submit-to-stores"
  | "view-analytics"
  | "manage-members"
  | "delete-game"
  | "manage-billing";

const ROLE_PERMISSIONS: Record<TeamRole, Permission[]> = {
  owner: [
    "view-game","edit-levels","edit-config","publish-content",
    "manage-builds","submit-to-stores","view-analytics",
    "manage-members","delete-game","manage-billing",
  ],
  admin: [
    "view-game","edit-levels","edit-config","publish-content",
    "manage-builds","submit-to-stores","view-analytics","manage-members",
  ],
  editor: [
    "view-game","edit-levels","edit-config","publish-content","view-analytics",
  ],
  viewer: ["view-game","view-analytics"],
};

export function hasPermission(role: TeamRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

/**
 * Express middleware — attaches team role to request.
 * Use like: router.post("/publish", requirePermission("publish-content"), handler)
 */
export function requirePermission(permission: Permission) {
  return async (req: any, res: any, next: any) => {
    const member = await prisma.teamMember.findFirst({
      where: { userId: req.userId, team: { projects: { some: { id: req.params.projectId } } } }
    });
    const role = (member?.role ?? "viewer") as TeamRole;
    if (!hasPermission(role, permission)) {
      return res.status(403).json({ error: "Insufficient permissions", required: permission });
    }
    req.teamRole = role;
    next();
  };
}
```

---

## Step 3: Invite Flow API

Add to `apps/api/src/routes/teams.routes.ts`:

```typescript
/** POST /teams/:id/invite — send an invite email */
router.post("/:id/invite", requireAuth, async (req, res, next) => {
  try {
    const { email, role } = req.body;

    // Verify requester is admin/owner
    const member = await prisma.teamMember.findFirst({
      where: { teamId: req.params.id, userId: req.userId }
    });
    if (!["owner","admin"].includes(member?.role ?? "")) {
      return res.status(403).json({ error: "Only admins can invite members" });
    }

    // Check seat limit (Studio = 5 seats)
    const memberCount = await prisma.teamMember.count({ where: { teamId: req.params.id } });
    if (memberCount >= 5) {
      return res.status(400).json({ error: "Team is at capacity (5 members). Upgrade for more seats." });
    }

    const invite = await prisma.teamInvite.create({
      data: {
        teamId: req.params.id,
        email,
        role,
        expiresAt: new Date(Date.now() + 7 * 86400000), // 7 days
        invitedBy: req.userId!,
      }
    });

    const team = await prisma.team.findUnique({ where: { id: req.params.id } });
    const inviteUrl = `${process.env.FRONTEND_URL}/join?token=${invite.token}`;

    // Send invite email
    await emailService.send({
      to: email,
      subject: `You're invited to join ${team?.name} on FORGE`,
      body: `
        You've been invited to collaborate on a game.
        Click to accept: ${inviteUrl}
        This invite expires in 7 days.
      `,
    });

    res.json({ message: `Invite sent to ${email}` });
  } catch (err) { next(err); }
});

/** GET /join?token=xxx — accept an invite */
router.get("/join", async (req, res, next) => {
  try {
    const invite = await prisma.teamInvite.findUnique({
      where: { token: req.query.token as string }
    });

    if (!invite || invite.expiresAt < new Date() || invite.usedAt) {
      return res.status(400).json({ error: "Invite is expired or already used" });
    }

    // Redirect to sign-up/sign-in with invite context
    res.redirect(`${process.env.FRONTEND_URL}/signup?invite=${invite.token}&email=${invite.email}`);
  } catch (err) { next(err); }
});
```

---

## Step 4: Edit Lock System

Add to `apps/api/src/routes/content.routes.ts`:

```typescript
/** POST /content/:projectId/lock/:resource — acquire an edit lock */
router.post("/:projectId/lock/:resource", requireAuth, async (req, res) => {
  const { projectId, resource } = req.params;
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 min

  try {
    // Upsert — extend lock if same user already holds it
    const lock = await prisma.editLock.upsert({
      where: { projectId_resource: { projectId, resource } },
      create: { projectId, resource, lockedBy: req.userId!, expiresAt },
      update: (await prisma.editLock.findUnique({
        where: { projectId_resource: { projectId, resource } }
      }))?.lockedBy === req.userId
        ? { expiresAt }           // Same user — extend
        : {},                       // Different user — don't update
    });

    if (lock.lockedBy !== req.userId && lock.expiresAt > new Date()) {
      // Someone else holds the lock
      const holder = await prisma.user.findUnique({ where: { id: lock.lockedBy }, select: { email: true } });
      return res.status(409).json({
        locked: true,
        lockedBy: holder?.email ?? "another user",
        expiresAt: lock.expiresAt,
      });
    }

    res.json({ acquired: true, expiresAt });
  } catch (err) {
    res.status(500).json({ error: "Lock acquisition failed" });
  }
});

/** DELETE /content/:projectId/lock/:resource — release lock */
router.delete("/:projectId/lock/:resource", requireAuth, async (req, res) => {
  await prisma.editLock.deleteMany({
    where: {
      projectId: req.params.projectId,
      resource: req.params.resource,
      lockedBy: req.userId!,
    }
  });
  res.json({ released: true });
});
```

---

## Step 5: Collaboration Indicators in Studio UI

Add to `apps/web/src/components/studio/CollabPresence.tsx`:

```tsx
/**
 * Shows who else is currently viewing/editing the game.
 * Uses polling every 30 seconds — simple, no WebSocket needed.
 */
export function CollabPresence({ projectId }: { projectId: string }) {
  const [members, setMembers] = useState<ActiveMember[]>([]);

  useEffect(() => {
    const poll = async () => {
      const { data } = await api.get(`/projects/${projectId}/active-members`);
      setMembers(data.members);
    };
    poll();
    const interval = setInterval(poll, 30000);
    return () => clearInterval(interval);
  }, [projectId]);

  if (members.length <= 1) return null; // Only me — don't show

  return (
    <div className="flex items-center gap-1">
      {members.slice(0, 4).map(m => (
        <div key={m.userId}
          title={m.displayName}
          className="w-7 h-7 rounded-full flex items-center justify-center
                     text-xs font-bold border-2 border-gray-900"
          style={{ backgroundColor: m.color }}
        >
          {m.displayName.charAt(0).toUpperCase()}
        </div>
      ))}
      {members.length > 4 && (
        <span className="text-xs text-gray-500">+{members.length - 4}</span>
      )}
    </div>
  );
}

interface ActiveMember {
  userId: string;
  displayName: string;
  color: string;
  lastSeen: string;
}
```

---

## Completion Status

Write `team-collab-agent-complete.json`:
```json
{
  "agent": "team-collab-agent",
  "status": "complete",
  "timestamp": "{ISO timestamp}",
  "tablesAdded": ["Team", "TeamMember", "TeamInvite", "EditLock"],
  "roles": ["owner", "admin", "editor", "viewer"],
  "seatLimit": 5,
  "inviteFlow": "Email invite with 7-day expiry token",
  "conflictPrevention": "5-minute edit locks per resource",
  "presenceIndicators": "Avatar stack showing active collaborators"
}
```
