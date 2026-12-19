import { after } from "next/server";
import { ApiError, apiJson, apiResponse, apiUser, idParam, jsonInput } from "@/server/api";
import { beginCheckout, billingAccess, billingOverview, openBillingPortal, reconcileSeats } from "@/server/billing";
import { archiveCatalogEntry, catalogPageInput, changeIssueType, issueTypeInput, issueTypeKeySchema, readCatalog } from "@/server/issue-catalog";
import { exportWorkspace } from "@/server/portability";
import { listSpaceDirectory, spaceDirectoryInput, workspaceAccess } from "@/server/projects";
import { addOrganizationMember, changeMember, createInvite, deleteWorkspace, deleteWorkspaceInput, inviteInput, leaveOrganization, memberChange, organizationMemberInput, readTeam, revokeInvite, teamDirectoryInput, updateWorkspaceDetails, updateWorkspaceDetailsInput } from "@/server/team";

type Context = RouteContext<"/api/workspaces/[workspaceId]/settings/[[...item]]">;

async function dispatch(request: Request, context: Context) {
  const user = await apiUser(request);
  const { workspaceId, item = [] } = await context.params;
  const workspace = idParam(workspaceId);
  const [section, id] = item;
  if (item.length > 2) throw new ApiError(404, "Not found.");
  if (!section) {
    if (request.method === "GET") {
      const query = teamDirectoryInput.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (!query.success) throw new ApiError(400, "Invalid member search.");
      return apiJson(await readTeam(user.id, workspace, query.data));
    }
    if (request.method === "PATCH") {
      return apiJson(await updateWorkspaceDetails(user.id, workspace, await jsonInput(request, updateWorkspaceDetailsInput)));
    }
    if (request.method === "DELETE") {
      const { name } = await jsonInput(request, deleteWorkspaceInput);
      await deleteWorkspace(user.id, workspace, name);
      return apiJson({ deleted: true });
    }
  }
  if (section === "invitations") {
    if (!id && request.method === "POST") return apiJson(await createInvite(user.id, workspace, await jsonInput(request, inviteInput)), 201);
    if (id && request.method === "DELETE") {
      await revokeInvite(user.id, workspace, idParam(id));
      return apiJson({ revoked: true });
    }
  }
  if (section === "members" && !id && request.method === "POST") {
    await addOrganizationMember(user.id, workspace, await jsonInput(request, organizationMemberInput));
    after(() => reconcileSeats(workspace).catch(() => console.error("Seat reconciliation will be retried.")));
    return apiJson({ added: true }, 201);
  }
  if (section === "members" && id) {
    if (request.method === "PATCH") {
      const { role } = await jsonInput(request, memberChange);
      await changeMember(user.id, workspace, id, role);
      return apiJson({ updated: true });
    }
    if (request.method === "DELETE") {
      await changeMember(user.id, workspace, id);
      after(() => reconcileSeats(workspace).catch(() => console.error("Seat reconciliation will be retried.")));
      return apiJson({ removed: true });
    }
  }
  if (section === "leave" && !id && request.method === "DELETE") {
    await leaveOrganization(user.id, workspace);
    after(() => reconcileSeats(workspace).catch(() => console.error("Seat reconciliation will be retried.")));
    return apiJson({ left: true });
  }
  if (section === "billing") {
    if (!id && request.method === "GET") return apiJson(await billingOverview(user.id, workspace));
    if (id === "checkout" && request.method === "POST") return apiJson(await beginCheckout(user, workspace));
    if (id === "portal" && request.method === "POST") return apiJson(await openBillingPortal(user.id, workspace));
  }
  if (section === "labels" || section === "issue-types") {
    if (!id && request.method === "GET") {
      const input = catalogPageInput.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (!input.success) throw new ApiError(400, "Invalid label filters.");
      return apiJson(await readCatalog(user.id, workspace, input.data));
    }
    if (!id && request.method === "POST") {
      await changeIssueType(user.id, workspace, { input: await jsonInput(request, issueTypeInput) });
      return apiJson({ saved: true }, 201);
    }
    if (id && (request.method === "PATCH" || request.method === "DELETE")) {
      const key = issueTypeKeySchema.safeParse(id);
      if (!key.success) throw new ApiError(404, "Label not found.");
      if (request.method === "DELETE") {
        await changeIssueType(user.id, workspace, { id: key.data, input: { deleted: true } });
        return apiJson({ deleted: true });
      }
      await changeIssueType(user.id, workspace, { id: key.data, input: await jsonInput(request, issueTypeInput.or(archiveCatalogEntry)) });
      return apiJson({ saved: true });
    }
  }
  if (section === "spaces" && !id && request.method === "GET") {
    const { role } = await workspaceAccess(user.id, workspace);
    const billing = await billingAccess(workspace);
    if (!billing.canReadProjects) throw new ApiError(402, "Space access is paused. The organization owner can manage billing in Settings.");
    const filters = spaceDirectoryInput.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!filters.success) throw new ApiError(400, "Invalid space filters.");
    return apiJson({ ...await listSpaceDirectory(user.id, workspace, filters.data), canCreate: role !== "member" && billing.canWrite });
  }
  if (section === "export" && !id && request.method === "GET") {
    const data = await exportWorkspace(user.id, workspace);
    return new Response(data, { headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="sprintler-workspace.json"',
      "cache-control": "private, no-store",
    } });
  }
  throw new ApiError(404, "Not found.");
}

function handle(request: Request, context: Context) {
  return apiResponse(() => dispatch(request, context));
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
