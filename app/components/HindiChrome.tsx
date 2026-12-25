import Link from "next/link";
import type { ReactNode } from "react";
import Brand from "./Brand";
import { SwitchToEnglish } from "./HindiSwitch";

export default function HindiPage({ children }: { children: ReactNode }) {
  return (
    <>
      <a className="skipLink" href="#main-content">सीधे जानकारी पर जाएं</a>
      <header className="topbar personNav">
        <Link className="brand" href="/hi" aria-label="NetaWorth होम"><Brand /></Link>
        <nav aria-label="भाषा" className="mapPageNav"><SwitchToEnglish /></nav>
      </header>
      {children}
      <footer>
        <Link className="brand" href="/hi"><Brand /></Link>
        <p>ये आंकड़े चुनावी हलफ़नामों में खुद घोषित किए गए हैं। इनका ऑडिट नहीं हुआ है।</p>
        <nav aria-label="परियोजना की जानकारी"><Link href="/about">जानकारी (English)</Link><Link href="/about#corrections">गलती बताएं (English)</Link></nav>
      </footer>
    </>
  );
}
