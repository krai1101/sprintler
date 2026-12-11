import { Brand } from "@/components/brand";
import { NotFoundMessage } from "@/components/not-found-message";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex min-h-16 items-center border-b px-5 sm:px-8">
        <Brand />
      </header>
      <main className="grid flex-1 place-items-center px-6 py-12">
        <NotFoundMessage />
      </main>
    </div>
  );
}
