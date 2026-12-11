import Image from "next/image";
import Link from "next/link";

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex w-fit items-center gap-2.5 rounded-md font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-ring">
      <Image src="/icon.png" width={32} height={32} alt="" unoptimized className="size-8 shrink-0" />
      Sprintler
    </Link>
  );
}
