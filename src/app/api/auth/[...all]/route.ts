import { connection } from "next/server";
import { getAuth } from "@/server/auth";

async function handleAuth(request: Request) {
  await connection();
  return getAuth().handler(request);
}

export { handleAuth as GET, handleAuth as POST };
