
import type { SQLiteDatabase } from "expo-sqlite";

export async function initializeDatabase(db: SQLiteDatabase) {
  await db.execAsync(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY NOT NULL,
      full_name TEXT,
      avatar_url TEXT,
      local_avatar_uri TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS chats (
      id TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      title TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY NOT NULL,
      chat_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK (
        role IN ('user', 'assistant', 'system')
      ),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (chat_id)
        REFERENCES chats(id)
        ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_chats_user_id
      ON chats(user_id);

    CREATE INDEX IF NOT EXISTS idx_messages_chat_id
      ON messages(chat_id);

    CREATE INDEX IF NOT EXISTS idx_messages_created_at
      ON messages(chat_id, created_at);
  `);
}

export async function getLocalProfile(
  db: SQLiteDatabase,
  userId: string
) {
  return db.getFirstAsync(
    "SELECT * FROM profiles WHERE id = ?",
    [userId]
  );
}

export type DBChat = {
  id: string;
  user_id: string;
  title: string | null;
  created_at: string;
  updated_at: string;
};

export type DBMessage = {
  id: string;
  chat_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  created_at: string;
};

export async function createChat(
  db: SQLiteDatabase,
  { id, userId, title }: { id: string; userId: string; title: string }
) {
  await db.runAsync(
    "INSERT INTO chats (id, user_id, title) VALUES (?, ?, ?)",
    [id, userId, title]
  );
}

export async function getChats(
  db: SQLiteDatabase,
  userId: string
): Promise<DBChat[]> {
  return db.getAllAsync<DBChat>(
    "SELECT * FROM chats WHERE user_id = ? ORDER BY updated_at DESC",
    [userId]
  );
}

export async function getChatById(
  db: SQLiteDatabase,
  chatId: string
): Promise<DBChat | null> {
  return db.getFirstAsync<DBChat>(
    "SELECT * FROM chats WHERE id = ?",
    [chatId]
  );
}

export async function deleteChat(
  db: SQLiteDatabase,
  chatId: string
) {
  await db.runAsync("DELETE FROM chats WHERE id = ?", [chatId]);
}

export async function getChatMessages(
  db: SQLiteDatabase,
  chatId: string
): Promise<DBMessage[]> {
  return db.getAllAsync<DBMessage>(
    "SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC",
    [chatId]
  );
}

export async function insertMessage(
  db: SQLiteDatabase,
  {
    id,
    chatId,
    role,
    content,
  }: {
    id: string;
    chatId: string;
    role: "user" | "assistant" | "system";
    content: string;
  }
) {
  await db.runAsync(
    "INSERT INTO messages (id, chat_id, role, content) VALUES (?, ?, ?, ?)",
    [id, chatId, role, content]
  );
  await db.runAsync(
    "UPDATE chats SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    [chatId]
  );
}

export async function updateMessageContent(
  db: SQLiteDatabase,
  messageId: string,
  content: string
) {
  await db.runAsync(
    "UPDATE messages SET content = ? WHERE id = ?",
    [content, messageId]
  );
}
