"use client";

import { Avatar } from "@base-ui/react/avatar";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { avatarColorClass } from "@/lib/avatar-color";
import { cn } from "@/lib/utils";
import { IconPencil, IconUser, IconX } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { SettingsCard, SettingsRow, SettingsSection } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { apiRequest, errorMessage } from "@/lib/http";
import { maxProfilePictureBytes, profilePictureMimeTypes } from "@/lib/profile";
import { workspaceCacheKey } from "@/lib/project-queries";
import { profileQuery } from "@/lib/settings-queries";
import type { readProfile } from "@/server/profile";

type Profile = Awaited<ReturnType<typeof readProfile>>;
type Organization = { id: string; name: string; role: "owner" | "admin" | "member" };
const picturePath = /^\/api\/profile\/picture\?v=[a-f0-9-]{36}$/;
const profileDraft = ({ name, jobTitle, username }: Profile) => ({ name, jobTitle, username: username ?? "" });

export function ProfileSettings({ userId, initial, organization, picturesEnabled, emailChangeEnabled }: {
  userId: string; initial: Profile; organization?: Organization; picturesEnabled: boolean; emailChangeEnabled: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const filePicker = useRef<HTMLInputElement>(null);
  const options = profileQuery(userId);
  const { data: profile } = useQuery({ ...options, initialData: initial });
  const [edits, setDraft] = useState<Partial<ReturnType<typeof profileDraft>>>({});
  const draft = { ...profileDraft(profile), ...edits };
  const [dialog, setDialog] = useState<"email" | "leave">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const image = profile.image && picturePath.test(profile.image) ? profile.image : undefined;
  const initials = profile.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
  const dirty = draft.name !== profile.name || draft.jobTitle !== profile.jobTitle || draft.username !== (profile.username ?? "");
  const avatar = (
    <Avatar.Root className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-xs font-semibold">
      {image && <Avatar.Image src={image} alt="Your profile picture" className="size-full object-cover" />}
      <Avatar.Fallback className={cn("grid size-full place-items-center", initials && avatarColorClass)}>
        {initials || <IconUser aria-hidden className="size-4" />}
      </Avatar.Fallback>
    </Avatar.Root>
  );

  function begin(action: typeof dialog) {
    setError("");
    setNotice("");
    setDialog(action);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function updateProfileCache(update: (previous: Profile) => Profile) {
    await queryClient.cancelQueries({ queryKey: options.queryKey, exact: true });
    queryClient.setQueryData(options.queryKey, (current) => update(current ?? profile));
    void queryClient.invalidateQueries({
      predicate: ({ queryKey }) => queryKey[0] === "workspace" && queryKey[2] === userId,
      refetchType: "none",
    });
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty || busy) return;
    void run(async () => {
      const updated = await apiRequest<Profile>("/api/profile", { method: "PATCH", json: draft });
      await updateProfileCache(() => updated);
      setDraft({});
      setNotice("Profile saved.");
    });
  }

  function changeEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const newEmail = String(new FormData(event.currentTarget).get("email") ?? "").trim().toLowerCase();
    if (newEmail === profile.email.toLowerCase()) {
      setError("Enter a different email address.");
      return;
    }
    void run(async () => {
      const result = await authClient.changeEmail({ newEmail, callbackURL: window.location.pathname + window.location.search });
      if (result.error) throw new Error(result.error.message ?? "Could not request an email change. Try again.");
      setDialog(undefined);
      setNotice("Check your new inbox for a verification link.");
    });
  }

  function upload(file: File) {
    if (!profilePictureMimeTypes.some((type) => type === file.type) || file.size > maxProfilePictureBytes) {
      setNotice("");
      setError("Choose a JPEG, PNG, or WebP image up to 2 MB.");
      return;
    }
    void run(async () => {
      const response = await fetch("/api/profile/picture", { method: "PUT", body: file, headers: { "Content-Type": file.type } });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.image) throw new Error(data?.error ?? "Couldn’t upload your profile picture. Try again.");
      await updateProfileCache((previous) => ({ ...previous, image: data.image }));
      setNotice("Profile picture updated.");
    });
  }

  function removePicture() {
    void run(async () => {
      await apiRequest("/api/profile/picture", { method: "DELETE" });
      await updateProfileCache((previous) => ({ ...previous, image: null }));
      setNotice("Profile picture removed.");
    });
  }

  function leave() {
    if (!organization) return;
    void run(async () => {
      await apiRequest(`/api/workspaces/${organization.id}/settings/leave`, { method: "DELETE" });
      queryClient.removeQueries({ queryKey: workspaceCacheKey(organization.id) });
      router.replace("/organizations");
      router.refresh();
    });
  }

  return <div className="grid gap-8 sm:gap-11">
    <Form onSubmit={save} className="grid gap-3">
      <SettingsCard>
        <SettingsRow title="Profile picture">
          {picturesEnabled && <Input ref={filePicker} type="file" tabIndex={-1} aria-label="Choose a profile picture" accept={profilePictureMimeTypes.join(",")}
            className="hidden" onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) upload(file);
            }} />}
          {picturesEnabled || image ? <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button type="button" variant="ghost" size="icon" className="relative cursor-pointer rounded-full p-0 hover:ring-1 hover:ring-ring" />}
              aria-label="Manage profile picture"
              disabled={busy}
            >
              {avatar}
              <span aria-hidden className="pointer-events-none absolute inset-0.5 grid place-items-center rounded-full bg-black/50 text-white opacity-0 transition-opacity group-hover/button:opacity-100 group-focus-visible/button:opacity-100 group-aria-expanded/button:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100">
                <IconPencil className="size-4" />
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              {picturesEnabled && <DropdownMenuItem onClick={() => filePicker.current?.click()}>
                <IconPencil aria-hidden />
                {image ? "Change avatar" : "Upload avatar"}
              </DropdownMenuItem>}
              {image && <DropdownMenuItem variant="destructive" onClick={removePicture}>
                <IconX aria-hidden />
                Remove avatar
              </DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu> : avatar}
        </SettingsRow>
        <SettingsRow title="Email">
          <div className="flex min-w-0 items-center gap-2">
            <span className="wrap-anywhere text-sm">{profile.email}</span>
            {emailChangeEnabled && <Button type="button" variant="outline" size="icon-sm" className="rounded-full" aria-label="Change email"
              disabled={busy} onClick={() => begin("email")}>
              <IconPencil aria-hidden />
            </Button>}
          </div>
        </SettingsRow>
        <SettingsRow title="Full name" htmlFor="profile-name">
          <Input id="profile-name" className="sm:w-48" autoComplete="name" required maxLength={80} disabled={busy}
            value={draft.name} onChange={(event) => setDraft({ ...edits, name: event.target.value })} />
        </SettingsRow>
        <SettingsRow title="Title" htmlFor="profile-title" description={<span id="profile-title-hint">Your job title or role</span>}>
          <Input id="profile-title" className="sm:w-48" autoComplete="organization-title" maxLength={80} placeholder="Software engineer"
            aria-describedby="profile-title-hint" disabled={busy} value={draft.jobTitle}
            onChange={(event) => setDraft({ ...edits, jobTitle: event.target.value })} />
        </SettingsRow>
        <SettingsRow title="Username" htmlFor="profile-username" description={<span id="profile-username-hint">Optional. Use 2–32 letters, numbers, or underscores.</span>}>
          <Input id="profile-username" className="sm:w-48" autoComplete="username" autoCapitalize="none" maxLength={32}
            placeholder="Choose a username" aria-describedby="profile-username-hint" disabled={busy} value={draft.username}
            onChange={(event) => setDraft({ ...edits, username: event.target.value })} />
        </SettingsRow>
      </SettingsCard>
      {!dialog && error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      {dirty && <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" disabled={busy} onClick={() => {
          setDraft({});
          setError("");
          setNotice("");
        }}>Cancel</Button>
        <Button type="submit" disabled={busy || !draft.name.trim()} aria-busy={busy}>Save profile</Button>
      </div>}
    </Form>
    {organization && <SettingsSection title="Organization access">
      <SettingsCard>
        <SettingsRow title="Remove yourself from this organization" description={organization.role === "owner"
          ? "Transfer ownership before leaving this organization." : undefined}>
          <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={busy || organization.role === "owner"} onClick={() => begin("leave")}>Leave organization</Button>
        </SettingsRow>
      </SettingsCard>
    </SettingsSection>}
    {dialog && <Dialog open onOpenChange={(open) => { if (!open && !busy) setDialog(undefined); }}>
      <DialogContent showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>{dialog === "email" ? "Change email" : "Leave organization?"}</DialogTitle>
          <DialogDescription>{dialog === "email" ? "Verify your new address to finish changing your email." : `You’ll lose access to ${organization?.name} and its spaces. Issues assigned to you will become unassigned.`}</DialogDescription>
        </DialogHeader>
        {dialog === "email" ? <Form onSubmit={changeEmail} className="grid gap-4">
          <label className="grid gap-1.5 text-sm font-medium">New email
            <Input name="email" type="email" autoComplete="email" required disabled={busy} />
          </label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="outline" type="button" disabled={busy} onClick={() => setDialog(undefined)}>Cancel</Button>
            <Button type="submit" disabled={busy} aria-busy={busy}>Send verification link</Button>
          </DialogFooter>
        </Form> : <>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setDialog(undefined)}>Cancel</Button>
            <Button variant="destructive" disabled={busy} aria-busy={busy} onClick={leave}>Leave organization</Button>
          </DialogFooter>
        </>}
      </DialogContent>
    </Dialog>}
  </div>;
}
