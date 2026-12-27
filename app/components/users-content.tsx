"use client";

import { useQuery } from "@tanstack/react-query";

type UserRow = {
  id: string;
  email: string;
  djName: string;
  whatsapp: string;
  role: string;
  createdAt?: string;
};

export function UsersList({ showHeading = true }: { showHeading?: boolean }) {
  const { data, isLoading, isError } = useQuery<{ users: UserRow[] }>({
    queryKey: ["users"],
    queryFn: async () => {
      const r = await fetch("/api/users");
      if (!r.ok) throw new Error();
      return r.json();
    },
  });

  const users = data?.users ?? [];

  return (
    <div className={showHeading ? "mt-6" : ""}>
      {showHeading && (
        <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-muted-foreground">
          Users ({users.length})
        </h3>
      )}
      {isLoading && (
        <p className="text-sm text-muted-foreground">Loading users…</p>
      )}
      {isError && (
        <p className="text-sm text-red-400">Could not load users.</p>
      )}
      {!isLoading && !isError && users.length === 0 && (
        <p className="text-sm text-muted-foreground">No users yet.</p>
      )}
      <ul className="space-y-2">
        {users.map((u) => (
          <li
            key={u.id}
            className="flex items-center gap-3 rounded-xl border border-border/50 bg-muted/30 px-3.5 py-2.5"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
              {(u.djName || u.email).charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{u.djName || "—"}</p>
              <p className="truncate text-xs text-muted-foreground">{u.email}</p>
            </div>
            <div className="shrink-0 text-right">
              <span
                className={`inline-block rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                  u.role === "super-admin"
                    ? "bg-amber-500/15 text-amber-400"
                    : "bg-primary/10 text-primary"
                }`}
              >
                {u.role}
              </span>
              {u.whatsapp && (
                <p className="mt-0.5 text-[10px] text-muted-foreground">{u.whatsapp}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function UsersContent() {
  return (
    <main className="flex h-full w-full flex-col overflow-y-auto panel-scroll scrollbar-thin">
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">
        <h2 className="mb-1 text-lg font-semibold">Users</h2>
        <p className="mb-5 text-sm text-muted-foreground">
          Everyone registered on Atbriz Vibes.
        </p>
        <UsersList showHeading={false} />
      </div>
    </main>
  );
}
