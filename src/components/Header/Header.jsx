export default function Header() {
  return (
    <header className="flex items-center justify-between border-b-2 border-[#7298AF] bg-[#042A41] px-6 py-3 text-[#EAFFFF]">
      <div>Logo</div>
      <nav className="flex gap-6">
        <a href="#" className="text-[#C2E8FF] hover:underline">Home</a>
        <a href="#" className="text-[#C2E8FF] hover:underline">About</a>
        <a href="#" className="text-[#C2E8FF] hover:underline">Contact</a>
      </nav>
    </header>
  );
}