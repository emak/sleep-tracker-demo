import Link from 'next/link';

export function PageHeader({ title }: { title: string }) {
  return (
    <div className="flex items-center justify-between mb-6">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <Link href="/dashboard" className="text-sm underline">
        Back
      </Link>
    </div>
  );
}
