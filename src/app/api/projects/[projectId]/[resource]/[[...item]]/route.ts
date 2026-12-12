import { accountEmailSchema, ApiError, apiJson, apiResponse, apiUser, idParam, jsonInput } from "@/server/api";
import { z } from "zod";
import { activeSpaceLabelCount, archiveCatalogEntry, catalogPageInput, changeSpaceIssueType, issueTypeInput, labelSearchInput, readSpaceCatalog, searchLabels } from "@/server/issue-catalog";
import { parseIssueNumber } from "@/lib/organization-paths";
import { addComment, changeComment, commentUpdate, createIssues, deleteIssue, issuePatch, issueSearch, issueSection, issueSectionQuery, moveIssuesToSprint, newComment, newIssue, readCommentReplies, readIssue, readIssueSection, searchIssues, sprintMove, updateIssue } from "@/server/issues";
import { addSpaceMember, assigneeSearch, changeColumn, changeSpaceMember, columnInput, columnUpdate, leaveSpace, listStatuses, memberListInput, projectAccess, readSpacePeople, searchAssignees, spaceMemberCounts, spaceMemberInput } from "@/server/projects";
import { csvInput, exportProject, processImport } from "@/server/portability";
import { changeSprint, createSprint, deleteSprint, listCompletedSprints, newSprint, readSprint, sprintChange } from "@/server/sprints";

type Context = RouteContext<"/api/projects/[projectId]/[resource]/[[...item]]">;

async function dispatch(request: Request, context: Context) {
  const user = await apiUser(request);
  const { projectId, resource, item = [] } = await context.params;
  const project = idParam(projectId);
  const [id, child, childId] = item;
  if (resource === "issues" && id && child === "comments" && childId && item.length === 3) {
    if (request.method === "GET") {
      const input = issueSectionQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (!input.success) throw new ApiError(400, "Invalid reply page.");
      return apiJson(await readCommentReplies(user.id, project, idParam(id), idParam(childId), input.data.page));
    }
    if (request.method === "PATCH") {
      return apiJson(await changeComment(user.id, project, idParam(id), idParam(childId), await jsonInput(request, commentUpdate, 128_000)));
    }
    if (request.method === "DELETE") {
      return apiJson(await changeComment(user.id, project, idParam(id), idParam(childId)));
    }
  }
  if (item.length > 2) throw new ApiError(404, "Not found.");

  if (resource === "overview" && !id && request.method === "GET") {
    const access = await projectAccess(user.id, project);
    const [{ members, otherAdmins }, statuses, labels] = await Promise.all([
      spaceMemberCounts(project, user.id), listStatuses(project), activeSpaceLabelCount(access.workspaceId, project),
    ]);
    const canLeave = access.role === "member" || otherAdmins > 0;
    return apiJson({ members, statuses: statuses.length, labels,
      archived: Boolean(access.archivedAt), canLeave });
  }

  if (resource === "labels" && !child) {
    if (id === "search" && request.method === "GET") {
      const input = labelSearchInput.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (!input.success) throw new ApiError(400, "Invalid label search.");
      return apiJson(await searchLabels(user.id, project, input.data.q));
    }
    if (!id && request.method === "GET") {
      const input = catalogPageInput.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (!input.success) throw new ApiError(400, "Invalid label filters.");
      return apiJson(await readSpaceCatalog(user.id, project, input.data));
    }
    if (!id && request.method === "POST") {
      await changeSpaceIssueType(user.id, project, { input: await jsonInput(request, issueTypeInput) });
      return apiJson({ saved: true }, 201);
    }
    if (id && request.method === "PATCH") {
      await changeSpaceIssueType(user.id, project, { id: idParam(id), input: await jsonInput(request, issueTypeInput.or(archiveCatalogEntry)) });
      return apiJson({ saved: true });
    }
    if (id && request.method === "DELETE") {
      await changeSpaceIssueType(user.id, project, { id: idParam(id), input: { deleted: true } });
      return apiJson({ deleted: true });
    }
  }

  if (resource === "assignees" && !id && request.method === "GET") {
    const query = assigneeSearch.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!query.success) throw new ApiError(400, "Invalid assignee search.");
    return apiJson(await searchAssignees(user.id, project, query.data));
  }

  if (resource === "people" && !id) {
    const query = memberListInput.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!query.success) throw new ApiError(400, "Invalid member search.");
    if (request.method === "GET") return apiJson(await readSpacePeople(user.id, project, query.data));
    if (request.method === "POST") {
      const { email } = await jsonInput(request, z.strictObject({ email: accountEmailSchema }));
      await addSpaceMember(user.id, project, email);
      return apiJson(await readSpacePeople(user.id, project, query.data), 201);
    }
    if (request.method === "PATCH") {
      await changeSpaceMember(user.id, project, await jsonInput(request, spaceMemberInput));
      return apiJson(await readSpacePeople(user.id, project, query.data));
    }
  }
  if (resource === "people" && id === "me" && !child && request.method === "DELETE") {
    await leaveSpace(user.id, project);
    return apiJson({ left: true });
  }

  if (resource === "issues") {
    if (request.method === "GET" && id && child) {
      const section = issueSection.safeParse(child);
      const input = issueSectionQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (!section.success) throw new ApiError(404, "Not found.");
      if (!input.success) throw new ApiError(400, "Invalid issue page.");
      return apiJson(await readIssueSection(user.id, project, idParam(id), section.data, input.data.page));
    }
    if (request.method === "PATCH" && id === "sprint" && !child) {
      return apiJson(await moveIssuesToSprint(user.id, project, await jsonInput(request, sprintMove)));
    }
    if (request.method === "GET" && !id) {
      const query = issueSearch.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (!query.success) throw new ApiError(400, "Invalid issue filters.");
      return apiJson(await searchIssues(user.id, project, query.data));
    }
    if (request.method === "POST" && !id) {
      const [issue] = await createIssues(user.id, project, [await jsonInput(request, newIssue, 384_000)]);
      return apiJson({ issue }, 201);
    }
    if (request.method === "POST" && id && child === "comments") {
      const input = await jsonInput(request, newComment, 64_000);
      const comment = await addComment(user.id, project, idParam(id), input);
      return apiJson({ comment: { ...comment, author: user.name } }, 201);
    }
    if (id && !child) {
      if (request.method === "GET") return apiJson(await readIssue(user.id, project, parseIssueNumber(id) ?? idParam(id)));
      const issue = idParam(id);
      if (request.method === "PATCH") return apiJson(await updateIssue(user.id, project, issue, await jsonInput(request, issuePatch, 640_000)));
      if (request.method === "DELETE") {
        await deleteIssue(user.id, project, issue);
        return apiJson({ deleted: true });
      }
    }
  }

  if (resource === "sprints" && !child) {
    if (request.method === "GET") {
      const input = issueSectionQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (!input.success) throw new ApiError(400, "Invalid sprint page.");
      return apiJson(id ? await readSprint(user.id, project, idParam(id), input.data.page) : await listCompletedSprints(user.id, project, input.data.page));
    }
    if (request.method === "POST" && !id) {
      return apiJson({ sprint: await createSprint(user.id, project, await jsonInput(request, newSprint)) }, 201);
    }
    if (id) {
      const sprint = idParam(id);
      if (request.method === "PATCH") return apiJson(await changeSprint(user.id, project, sprint, await jsonInput(request, sprintChange)));
      if (request.method === "DELETE") {
        await deleteSprint(user.id, project, sprint);
        return apiJson({ deleted: true });
      }
    }
  }

  if (resource === "statuses" && !child) {
    if (request.method === "POST" && !id) {
      return apiJson({ statuses: await changeColumn(user.id, project, { kind: "create", input: await jsonInput(request, columnInput) }) }, 201);
    }
    if (request.method === "PATCH" && id) {
      return apiJson({ statuses: await changeColumn(user.id, project, { kind: "update", id: idParam(id), input: await jsonInput(request, columnUpdate) }) });
    }
    if (request.method === "DELETE" && id) {
      return apiJson({ statuses: await changeColumn(user.id, project, { kind: "delete", id: idParam(id) }) });
    }
  }

  if (resource === "import" && !id && request.method === "POST") {
    return apiJson(await processImport(user.id, project, await jsonInput(request, csvInput, 600_000)));
  }
  if (resource === "export" && !id && request.method === "GET") {
    const { body, filename } = await exportProject(user.id, project);
    return new Response(body, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="' + filename + '"',
        "cache-control": "private, no-store",
      },
    });
  }

  throw new ApiError(404, "Not found.");
}

function handle(request: Request, context: Context) {
  return apiResponse(() => dispatch(request, context));
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
