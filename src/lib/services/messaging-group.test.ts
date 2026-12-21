import { describe, it, expect, vi, beforeEach } from "vitest"

const {
  mockConversationCreate,
  mockConversationFindFirst,
  mockConversationUpdate,
  mockParticipantCreateMany,
  mockParticipantDelete,
  mockParticipantUpdate,
  mockUserFindMany,
  mockUserFindUnique,
  mockMessageCreate,
  mockMessageUpdateMany,
  mockMessageFindMany,
  mockPublishMessage,
  mockInvalidatePrefix,
} = vi.hoisted(() => ({
  mockConversationCreate: vi.fn(),
  mockConversationFindFirst: vi.fn(),
  mockConversationUpdate: vi.fn(),
  mockParticipantCreateMany: vi.fn(),
  mockParticipantDelete: vi.fn(),
  mockParticipantUpdate: vi.fn(),
  mockUserFindMany: vi.fn(),
  mockUserFindUnique: vi.fn(),
  mockMessageCreate: vi.fn(),
  mockMessageUpdateMany: vi.fn(),
  mockMessageFindMany: vi.fn(),
  mockPublishMessage: vi.fn().mockResolvedValue(undefined),
  mockInvalidatePrefix: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@nba/lib/db", () => ({
  prisma: {
    conversation: {
      create: mockConversationCreate,
      findFirst: mockConversationFindFirst,
      update: mockConversationUpdate,
    },
    conversationParticipant: {
      createMany: mockParticipantCreateMany,
      delete: mockParticipantDelete,
      update: mockParticipantUpdate,
    },
    user: { findMany: mockUserFindMany, findUnique: mockUserFindUnique },
    message: {
      create: mockMessageCreate,
      updateMany: mockMessageUpdateMany,
      findMany: mockMessageFindMany,
    },
  },
}))

vi.mock("@nba/lib/redis-pubsub", () => ({
  publishMessage: mockPublishMessage,
  publishMessageRead: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@nba/lib/cache", () => ({
  invalidatePrefix: mockInvalidatePrefix,
}))

vi.mock("@nba/lib/services/notifications", () => ({
  notify: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@nba/lib/storage", () => ({
  getStorage: vi.fn(),
}))

import {
  normalizeParticipantIds,
  canManageGroup,
  conversationDisplayTitle,
  createGroupConversation,
  addGroupParticipants,
  removeGroupParticipant,
  GROUP_MAX_PARTICIPANTS,
} from "./messaging"

const OWNER = "00000000-0000-4000-8000-000000000001"
const MEMBER = "00000000-0000-4000-8000-000000000002"
const OTHER = "00000000-0000-4000-8000-000000000003"
const STRANGER = "00000000-0000-4000-8000-000000000004"
const GROUP_ID = "00000000-0000-4000-8000-000000000099"

function participant(userId: string, role = "MEMBER", createdAt = new Date("2026-12-01")) {
  return { conversationId: GROUP_ID, userId, role, createdAt }
}

function group(participants: ReturnType<typeof participant>[]) {
  return { id: GROUP_ID, type: "GROUP", title: "Équipe", participants }
}

beforeEach(() => {
  vi.clearAllMocks()
  mockUserFindUnique.mockResolvedValue({ role: { name: "MEMBER" } })
  mockUserFindMany.mockImplementation(async ({ where }: { where: { id: { in: string[] } } }) =>
    where.id.in.map((id) => ({ id })),
  )
  mockPublishMessage.mockResolvedValue(undefined)
})

describe("helpers purs", () => {
  it("normalizeParticipantIds déduplique et exclut l'acteur", () => {
    expect(normalizeParticipantIds(OWNER, [MEMBER, MEMBER, " ", OWNER, OTHER])).toEqual([
      MEMBER,
      OTHER,
    ])
  })

  it("canManageGroup : OWNER ou modérateur", () => {
    expect(canManageGroup("OWNER", false)).toBe(true)
    expect(canManageGroup("MEMBER", true)).toBe(true)
    expect(canManageGroup("MEMBER", false)).toBe(false)
    expect(canManageGroup(undefined, false)).toBe(false)
  })

  it("conversationDisplayTitle : titre du groupe, sinon fallback participants", () => {
    expect(
      conversationDisplayTitle({ type: "GROUP", title: "Projet X", participantNames: ["A"], myId: OWNER }),
    ).toBe("Projet X")
    expect(
      conversationDisplayTitle({ type: "GROUP", title: null, participantNames: ["A", "B", "C", "D"], myId: OWNER }),
    ).toBe("A, B, C…")
    expect(
      conversationDisplayTitle({ type: "DIRECT", title: null, participantNames: ["Alice"], myId: OWNER }),
    ).toBe("Alice")
  })
})

describe("createGroupConversation", () => {
  it("crée un groupe avec le créateur OWNER et diffuse à tous", async () => {
    mockConversationCreate.mockResolvedValue({ id: GROUP_ID })

    const result = await createGroupConversation(OWNER, {
      title: "  Équipe  ",
      participantIds: [MEMBER, OTHER, MEMBER],
    })

    expect(result).toEqual({ conversationId: GROUP_ID, message: null })
    const data = mockConversationCreate.mock.calls[0][0].data
    expect(data.type).toBe("GROUP")
    expect(data.title).toBe("Équipe")
    expect(data.participants.create).toEqual([
      { userId: OWNER, role: "OWNER" },
      { userId: MEMBER },
      { userId: OTHER },
    ])
    expect(mockPublishMessage).toHaveBeenCalledTimes(3)
    expect(mockPublishMessage).toHaveBeenCalledWith(
      MEMBER,
      expect.objectContaining({ type: "CONVERSATION_UPDATED", conversationId: GROUP_ID }),
    )
  })

  it("refuse un titre vide", async () => {
    await expect(
      createGroupConversation(OWNER, { title: "   ", participantIds: [MEMBER] }),
    ).rejects.toMatchObject({ httpStatus: 400 })
  })

  it("refuse au-delà de la limite de participants", async () => {
    const ids = Array.from({ length: GROUP_MAX_PARTICIPANTS }, (_, i) =>
      `00000000-0000-4000-8000-${String(i + 10).padStart(12, "0")}`,
    )
    await expect(
      createGroupConversation(OWNER, { title: "Trop", participantIds: ids }),
    ).rejects.toMatchObject({ httpStatus: 400 })
    expect(mockConversationCreate).not.toHaveBeenCalled()
  })

  it("refuse un participant inexistant", async () => {
    mockUserFindMany.mockResolvedValue([])
    await expect(
      createGroupConversation(OWNER, { title: "Groupe", participantIds: [MEMBER] }),
    ).rejects.toMatchObject({ httpStatus: 404 })
  })
})

describe("addGroupParticipants", () => {
  it("refuse un simple participant", async () => {
    mockConversationFindFirst.mockResolvedValue(group([participant(OWNER, "OWNER"), participant(MEMBER)]))
    await expect(addGroupParticipants(GROUP_ID, MEMBER, [OTHER])).rejects.toMatchObject({
      httpStatus: 403,
    })
    expect(mockParticipantCreateMany).not.toHaveBeenCalled()
  })

  it("le créateur ajoute des participants (dédupliqués)", async () => {
    mockConversationFindFirst.mockResolvedValue(group([participant(OWNER, "OWNER"), participant(MEMBER)]))
    mockParticipantCreateMany.mockResolvedValue({ count: 1 })
    mockConversationUpdate.mockResolvedValue({})

    const result = await addGroupParticipants(GROUP_ID, OWNER, [OTHER, MEMBER, OTHER])

    expect(result).toEqual({ added: [OTHER] })
    expect(mockParticipantCreateMany).toHaveBeenCalledWith({
      data: [{ conversationId: GROUP_ID, userId: OTHER }],
      skipDuplicates: true,
    })
    expect(mockPublishMessage).toHaveBeenCalledTimes(3)
  })

  it("un modérateur peut gérer un groupe dont il est membre", async () => {
    mockConversationFindFirst.mockResolvedValue(group([participant(OWNER, "OWNER"), participant(MEMBER)]))
    mockUserFindUnique.mockResolvedValue({ role: { name: "ADMIN" } })
    mockParticipantCreateMany.mockResolvedValue({ count: 1 })
    mockConversationUpdate.mockResolvedValue({})

    await expect(addGroupParticipants(GROUP_ID, MEMBER, [OTHER])).resolves.toEqual({ added: [OTHER] })
  })

  it("404 si l'acteur n'est pas participant", async () => {
    mockConversationFindFirst.mockResolvedValue(null)
    await expect(addGroupParticipants(GROUP_ID, STRANGER, [OTHER])).rejects.toMatchObject({
      httpStatus: 404,
    })
  })
})

describe("removeGroupParticipant", () => {
  it("chacun peut quitter le groupe", async () => {
    mockConversationFindFirst.mockResolvedValue(group([participant(OWNER, "OWNER"), participant(MEMBER)]))
    mockParticipantDelete.mockResolvedValue({})

    await removeGroupParticipant(GROUP_ID, MEMBER, MEMBER)

    expect(mockParticipantDelete).toHaveBeenCalledWith({
      where: { conversationId_userId: { conversationId: GROUP_ID, userId: MEMBER } },
    })
  })

  it("refuse de retirer quelqu'un d'autre sans droit", async () => {
    mockConversationFindFirst.mockResolvedValue(group([participant(OWNER, "OWNER"), participant(MEMBER)]))
    await expect(removeGroupParticipant(GROUP_ID, MEMBER, OWNER)).rejects.toMatchObject({
      httpStatus: 403,
    })
  })

  it("promeut le plus ancien participant si l'OWNER part", async () => {
    mockConversationFindFirst.mockResolvedValue(
      group([
        participant(OWNER, "OWNER", new Date("2026-12-01")),
        participant(OTHER, "MEMBER", new Date("2026-12-02")),
        participant(MEMBER, "MEMBER", new Date("2026-12-03")),
      ]),
    )
    mockParticipantDelete.mockResolvedValue({})
    mockParticipantUpdate.mockResolvedValue({})

    await removeGroupParticipant(GROUP_ID, OWNER, OWNER)

    expect(mockParticipantUpdate).toHaveBeenCalledWith({
      where: { conversationId_userId: { conversationId: GROUP_ID, userId: OTHER } },
      data: { role: "OWNER" },
    })
  })

  it("refuse de retirer le dernier participant", async () => {
    mockConversationFindFirst.mockResolvedValue(group([participant(OWNER, "OWNER")]))
    await expect(removeGroupParticipant(GROUP_ID, OWNER, OWNER)).rejects.toMatchObject({
      httpStatus: 400,
    })
  })
})
