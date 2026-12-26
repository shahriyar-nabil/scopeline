import { MobileNav, Sidebar, TopBar } from "@/components/app-nav";
import { CrmProvider } from "@/components/crm-provider";

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return (
    <CrmProvider>
      <div className="flex">
        <Sidebar />
        <div className="flex min-h-dvh min-w-0 flex-1 flex-col lg:h-dvh">
          <TopBar />
          {children}
          <MobileNav />
        </div>
      </div>
    </CrmProvider>
  );
}
