import { describe, it, expect, vi, beforeEach } from "vitest"

const {
  mockConversationFindFirst,
  mockConversationUpdate,
  mockMessageCreate,
  mockParticipantsFindMany,
  mockPublishMessage,
  mockInvalidatePrefix,
  mockNotify,
  mockStorageUpload,
} = vi.hoisted(() => ({
  mockConversationFindFirst: vi.fn(),
  mockConversationUpdate: vi.fn(),
  mockMessageCreate: vi.fn(),
  mockParticipantsFindMany: vi.fn(),
  mockPublishMessage: vi.fn().mockResolvedValue(undefined),
  mockInvalidatePrefix: vi.fn().mockResolvedValue(undefined),
  mockNotify: vi.fn().mockResolvedValue(undefined),
  mockStorageUpload: vi.fn(),
}))

vi.mock("@nba/lib/db", () => ({
  prisma: {
    conversation: { findFirst: mockConversationFindFirst, update: mockConversationUpdate },
    conversationParticipant: { findMany: mockParticipantsFindMany },
    message: { create: mockMessageCreate },
  },
}))

vi.mock("@nba/lib/redis-pubsub", () => ({
  publishMessage: mockPublishMessage,
  publishMessageRead: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@nba/lib/cache", () => ({ invalidatePrefix: mockInvalidatePrefix }))
vi.mock("@nba/lib/services/notifications", () => ({ notify: mockNotify }))
vi.mock("@nba/lib/storage", () => ({
  getStorage: () => ({ upload: mockStorageUpload }),
}))

import {
  messageTypeForAttachment,
  sendMessage,
  uploadMessageAttachment,
  MESSAGE_AUDIO_MAX_SIZE,
} from "./messaging"

beforeEach(() => {
  vi.clearAllMocks()
  mockPublishMessage.mockResolvedValue(undefined)
  mockNotify.mockResolvedValue(undefined)
})

describe("messageTypeForAttachment", () => {
  it("classe audio, image, vidéo et document", () => {
    expect(messageTypeForAttachment("audio/webm")).toBe("AUDIO")
    expect(messageTypeForAttachment("audio/mp4")).toBe("AUDIO")
    expect(messageTypeForAttachment("image/png")).toBe("IMAGE")
    expect(messageTypeForAttachment("video/webm")).toBe("VIDEO")
    expect(messageTypeForAttachment("application/pdf")).toBe("DOCUMENT")
    expect(messageTypeForAttachment(null)).toBe("TEXT")
  })
})

describe("uploadMessageAttachment (audio)", () => {
  it("accepte une note vocale et la stocke", async () => {
    mockStorageUpload.mockResolvedValue({ path: "messages/note.webm", mimeType: "audio/webm", size: 1234 })
    const file = new File([new Uint8Array(10)], "note.webm", { type: "audio/webm" })

    const result = await uploadMessageAttachment(file)

    expect(mockStorageUpload).toHaveBeenCalledWith(file, "messages")
    expect(result).toMatchObject({ path: "messages/note.webm", mimeType: "audio/webm" })
  })

  it("refuse un type non supporté", async () => {
    const file = new File([new Uint8Array(10)], "x.zip", { type: "application/zip" })
    await expect(uploadMessageAttachment(file)).rejects.toThrow()
    expect(mockStorageUpload).not.toHaveBeenCalled()
  })

  it("refuse une note vocale trop volumineuse", async () => {
    const file = new File([new Uint8Array(MESSAGE_AUDIO_MAX_SIZE + 1)], "gros.webm", {
      type: "audio/webm",
    })
    await expect(uploadMessageAttachment(file)).rejects.toThrow(/trop volumineuse/)
    expect(mockStorageUpload).not.toHaveBeenCalled()
  })
})

describe("sendMessage (note vocale)", () => {
  it("persiste la durée et le type AUDIO, puis diffuse", async () => {
    mockConversationFindFirst.mockResolvedValue({ id: "conv-1" })
    mockConversationUpdate.mockResolvedValue({})
    mockParticipantsFindMany.mockResolvedValue([
      { userId: "other-1", user: { role: { name: "MEMBER" } } },
      { userId: "other-2", user: { role: { name: "MEMBER" } } },
    ])
    mockMessageCreate.mockResolvedValue({
      id: "msg-1",
      conversationId: "conv-1",
      senderId: "me",
      type: "AUDIO",
      content: "",
      attachmentUrl: "messages/note.webm",
      attachmentMime: "audio/webm",
      attachmentName: "note.webm",
      attachmentSize: 1234,
      attachmentDuration: 12,
      quotedMessageId: null,
      quotedMessage: null,
      readAt: null,
      createdAt: new Date("2026-12-21T10:00:00Z"),
      sender: { id: "me", name: "Moi" },
    })

    const dto = await sendMessage("conv-1", "me", "", {
      url: "messages/note.webm",
      mime: "audio/webm",
      name: "note.webm",
      size: 1234,
      duration: 12,
    })

    expect(mockMessageCreate.mock.calls[0][0].data).toMatchObject({
      type: "AUDIO",
      attachmentDuration: 12,
    })
    expect(dto).toMatchObject({ type: "AUDIO", attachmentDuration: 12 })
    // Diffusion broadcast aux autres participants.
    expect(mockPublishMessage).toHaveBeenCalledTimes(2)
  })
})
