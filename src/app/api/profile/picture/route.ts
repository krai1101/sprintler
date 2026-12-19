import { after } from "next/server";
import { ApiError, apiJson, apiResponse, apiUser } from "@/server/api";
import { readProfile, requireProfileWrite, setProfilePicture } from "@/server/profile";
import { deleteProfilePicture, downloadProfilePicture, uploadedPicture, uploadProfilePicture } from "@/server/profile-picture";

export function GET(request: Request) {
  return apiResponse(async () => {
    const user = await apiUser(request);
    const version = uploadedPicture((await readProfile(user.id)).image);
    if (!version || new URL(request.url).searchParams.get("v") !== version) throw new ApiError(404, "Profile picture not found.");
    return downloadProfilePicture(user.id, version);
  });
}

export function PUT(request: Request) {
  return apiResponse(async () => {
    const user = await apiUser(request);
    requireProfileWrite(user.id);
    const image = await uploadProfilePicture(user.id, request);
    let previous: string | null;
    try {
      previous = await setProfilePicture(user.id, image);
    } catch (error) {
      after(() => deleteProfilePicture(user.id, image));
      throw error;
    }
    after(() => deleteProfilePicture(user.id, previous));
    return apiJson({ image });
  });
}

export function DELETE(request: Request) {
  return apiResponse(async () => {
    const user = await apiUser(request);
    const previous = await setProfilePicture(user.id, null);
    after(() => deleteProfilePicture(user.id, previous));
    return apiJson({ image: null });
  });
}
