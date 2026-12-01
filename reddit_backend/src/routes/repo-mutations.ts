import { db } from "../db";
import { calculateDiff } from "./repo-diff-calculator";

export async function createRepoWithInit(
  ownerId: string,
  ownerUsername: string,
  opts: { name: string; description?: string; isPrivate?: boolean; initReadme?: boolean }
) {
  const cleanName = opts.name.trim().toLowerCase().replace(/[^a-z0-9-_.]/g, "-").replace(/^-+|-+$/g, "");
  if (!cleanName) return { error: "Invalid repository name", status: 400 as const };

  const existing = await db.repository.findUnique({ where: { ownerId_name: { ownerId, name: cleanName } } });
  if (existing) return { error: "Repository already exists with this name", status: 400 as const };

  const shortHash = crypto.randomUUID().replace(/-/g, "").slice(0, 7);
  const initReadme = opts.initReadme !== false;
  const readmeContent = `# ${cleanName}\n\n${opts.description || "A DevShare project repository."}\n`;

  const repo = await db.repository.create({
    data: {
      name: cleanName,
      description: opts.description || "",
      isPrivate: Boolean(opts.isPrivate),
      ownerId,
      branches: { create: { name: "main", isDefault: true } },
      commits: {
        create: {
          hash: shortHash,
          message: "Initial commit",
          authorName: ownerUsername,
          authorId: ownerId,
          changes: initReadme ? [{ path: "README.md", type: "CREATE", additions: 3, deletions: 0 }] : []
        }
      }
    },
    include: {
      owner: { select: { id: true, username: true, avatarUrl: true, avatarColor: true } },
      commits: true,
      branches: true
    }
  });

  if (initReadme) {
    await db.repoFile.create({
      data: {
        path: "README.md",
        content: readmeContent,
        size: readmeContent.length,
        repoId: repo.id,
        lastCommitId: repo.commits[0].id
      }
    });
  }

  return { repo };
}

export async function commitRepoChange(params: {
  repoId: string;
  userId: string;
  authorName: string;
  action: string;
  filePath: string;
  content?: string;
  message: string;
}) {
  const { repoId, userId, authorName, action, filePath, message } = params;
  const oldFile = await db.repoFile.findUnique({ where: { repoId_path: { repoId, path: filePath } } });
  const actionType = action === "DELETE" ? "DELETE" : (oldFile ? "UPDATE" : "CREATE");
  const nextContent = actionType === "DELETE" ? "" : (params.content ?? "");
  const diff = calculateDiff(oldFile?.content || "", nextContent);
  const shortHash = crypto.randomUUID().replace(/-/g, "").slice(0, 7);

  const commit = await db.repoCommit.create({
    data: {
      hash: shortHash,
      message: message.trim() || `${actionType} ${filePath}`,
      authorName,
      authorId: userId,
      repoId,
      changes: [{ path: filePath, type: actionType, additions: diff.additions, deletions: diff.deletions, diffLines: diff.lines }]
    }
  });

  if (actionType === "DELETE") {
    if (oldFile) await db.repoFile.delete({ where: { id: oldFile.id } });
  } else {
    await db.repoFile.upsert({
      where: { repoId_path: { repoId, path: filePath } },
      create: { path: filePath, content: nextContent, size: nextContent.length, repoId, lastCommitId: commit.id },
      update: { content: nextContent, size: nextContent.length, lastCommitId: commit.id }
    });
  }

  await db.repository.update({ where: { id: repoId }, data: { updatedAt: new Date() } });
  return commit;
}
