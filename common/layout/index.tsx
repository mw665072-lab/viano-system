"use client";
import { CapabilitiesProvider } from "@/components/billing/capabilities";
import { getCurrentUserId } from "@/lib/api";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, Suspense, useState, useEffect } from "react";
import Link from 'next/link';
import { useAddPropertyUsage } from '@/components/manage-properties/onboarding/shell';
import Navbar from "../navbar";
import Sidebar from "../sidebar";
import { PageHeader } from "../header";
import { MobileTabBar, MobileTopBar } from "../mobile-shell";
import { isAuthenticated, loginUrlFor } from "@/lib/api";
import { PageState, usePageState } from "./page-state";
import { pageMetaFor, NOT_FOUND } from "@/lib/page-meta";


/** Pages that set their own padding (the dashboard's spacing differs on phones and desktop). */
const SELF_PADDED = ["/shield", "/dashboard", "/messages", "/profile", "/requiring-action", "/top-appreciating-properties", "/billing"];

interface LayoutProps {
    children: ReactNode;
}

interface ShellHeaderProps {
    pathname: string;
    onToggleSidebar: () => void;
}

/** The page header from the route config; the query only matters for add-properties (?draft= is the review step). */
function ShellHeader({ pathname, onToggleSidebar }: ShellHeaderProps) {
    const searchParams = useSearchParams();
    const { notFound } = usePageState();
    if (notFound) return <PageHeader meta={NOT_FOUND} onToggleSidebar={onToggleSidebar} />;
    if (pathname === "/manage-properties/add-properties") return <AddPropertyHeader onToggleSidebar={onToggleSidebar} />;
    return <PageHeader meta={pageMetaFor(pathname, searchParams)} isProfilePage={pathname === "/profile"} onToggleSidebar={onToggleSidebar} />;
}

function AddPropertyHeader({ onToggleSidebar }: { onToggleSidebar: () => void }) {
    const { firstHome } = useAddPropertyUsage();
    const meta = pageMetaFor('/manage-properties/add-properties');
    return <PageHeader meta={firstHome ? { ...meta, title: 'Add your first home', breadcrumb: [] } : meta} onToggleSidebar={onToggleSidebar} />;
}

const Layout = ({ children }: LayoutProps) => {
    const [notFound, setNotFound] = useState(false);
    return <PageState.Provider value={{ notFound, setNotFound }}><AppLayout>{children}</AppLayout></PageState.Provider>;
};

const AppLayout = ({ children }: LayoutProps) => {
    const { notFound } = usePageState();
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [isCheckingAuth, setIsCheckingAuth] = useState(true);
    const pathname = usePathname();
    const router = useRouter();

    // Auth and landing pages should bypass the sidebar/navbar layout
    const isAuthPage = ["/forgot-password", "/broker/login", "/broker/signup", "/broker/invitation"].includes(pathname) || pathname === "/sign-up" || pathname.startsWith("/sign-up/") || pathname === "/login" || pathname === "/signup" || pathname === "/" || pathname === "/landing-page";

    useEffect(() => {
        const timer = setTimeout(() => {
        if (!isAuthPage && !notFound && !isAuthenticated()) {
            // Come back to this exact page (e.g. the monthly SMS link) after logging in.
            const returnPath = window.location.pathname + window.location.search;
            router.replace(pathname.startsWith("/broker") && pathname !== "/broker/register" ? `/broker/login?next=${encodeURIComponent(returnPath)}` : loginUrlFor(returnPath));
        } else {
            setIsCheckingAuth(false);
        }
        }, 0);
        return () => clearTimeout(timer);
    }, [pathname, isAuthPage, notFound, router]);

    if (isAuthPage || (notFound && !isAuthenticated())) {
        return <>{children}</>;
    }

    if (isCheckingAuth) {
        return <div hidden>{children}</div>;
    }

    // The brokerage overview owns its sidebar and header, after the same auth gate.
    if (pathname === "/broker") return <>{children}</>;

    const toggleSidebar = () => setIsSidebarOpen(open => !open);

    return (
        <CapabilitiesProvider key={getCurrentUserId() ?? "anonymous"}>
        <div className={`flex flex-col h-screen supports-[height:100dvh]:h-dvh ${pathname === "/manage-properties/add-properties" ? "add-property-task" : ""}`}>
            <div className="flex flex-1 overflow-hidden">
                {/* Sidebar - hidden on mobile */}
                <div className="hidden lg:block">
                    <Sidebar inactive={notFound} />
                </div>

                {/* Tablet sidebar overlay (768–1023px); phones use the tab bar instead */}
                {isSidebarOpen && (
                    <>
                        <div
                            className="fixed inset-0 bg-black/50 z-40 hidden md:block lg:hidden"
                            onClick={() => setIsSidebarOpen(false)}
                        />
                        <div className="fixed left-0 top-0 bottom-0 z-50 hidden md:block lg:hidden">
                            <Sidebar inactive={notFound} onClose={() => setIsSidebarOpen(false)} />
                        </div>
                    </>
                )}

                <div className="flex-1 flex flex-col overflow-hidden">
                    {/* Phones: the brand bar. 768px and up: the page header. */}
                    {pathname === "/shield" && !notFound ? <div className="md:hidden grid grid-cols-[1fr_auto_1fr] items-center px-4 py-3 border-b border-surface-border bg-surface text-ink"><Link href="/profile" className="flex min-h-11 items-center text-sm text-ink-muted">&lsaquo; Profile</Link><span className="text-[17px] font-extrabold">Shield</span></div> : !notFound && ["/requiring-action", "/top-appreciating-properties", "/billing"].includes(pathname) ? <div className="md:hidden grid grid-cols-[1fr_auto_1fr] items-center px-4 py-3 border-b border-surface-border bg-surface text-ink"><Link href={pathname === "/billing" ? "/profile" : "/dashboard"} className="flex min-h-11 items-center text-sm text-ink-muted">&lsaquo; {pathname === "/billing" ? "Profile" : "Home"}</Link><h1 className="text-[17px] font-extrabold">{pathname === "/billing" ? "Plans & billing" : pathname === "/requiring-action" ? "Needs attention" : "Top appreciating"}</h1></div> : pathname === "/manage-properties/add-properties" ? <div className="md:hidden grid grid-cols-[1fr_auto_1fr] items-center px-4 py-4 border-b border-surface-border bg-surface text-ink"><Link href="/manage-properties" className="text-sm text-ink-muted">&lsaquo; Properties</Link><span className="text-[17px] font-extrabold">Add property</span></div> : <MobileTopBar meta={notFound ? NOT_FOUND : pageMetaFor(pathname)} hideHeading={notFound} />}
                    <div className="desktop-task-header hidden md:contents">
                        {pathname === "/" ? (
                            <Navbar onToggleSidebar={toggleSidebar} />
                        ) : (
                            <Suspense fallback={<PageHeader meta={pageMetaFor(pathname)} isProfilePage={pathname === "/profile"} onToggleSidebar={toggleSidebar} />}>
                                <ShellHeader pathname={pathname} onToggleSidebar={toggleSidebar} />
                            </Suspense>
                        )}
                    </div>
                    {/* The only scrolling area; on phones it sits between the top bar and the tab bar. */}
                    <main className={`mobile-scroll relative flex-1 overflow-y-auto w-full ${pathname === "/manage-properties/add-properties"
                        ? "bg-page"
                        : (notFound || SELF_PADDED.includes(pathname) || pathname === "/manage-properties" || pathname.startsWith("/properties") || (pathname.startsWith("/manage-properties/") && !pathname.includes("add-properties")))
                            ? "bg-page"
                            : "bg-[#F8F9FB] dark:bg-[#0f0f0f] px-4 md:px-6 lg:px-8 py-4"}`}>
                        {children}
                    </main>
                    {pathname !== "/manage-properties/add-properties" && <MobileTabBar pathname={notFound ? "" : pathname} />}
                </div>
            </div>
        </div>
        </CapabilitiesProvider>
    );
};

export default Layout;

