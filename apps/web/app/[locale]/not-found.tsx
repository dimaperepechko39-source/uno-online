import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="prose">
      <h1>404</h1>
      <p>
        <Link href="/uk">UNO Online</Link>
      </p>
    </div>
  );
}
