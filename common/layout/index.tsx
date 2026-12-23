"use client";
import { CapabilitiesProvider } from "@/components/billing/capabilities";
import { getCurrentUserId, isAuthenticated, loginUrlFor } from "@/lib/api";
import { getBrokerContext } from "@/lib/brokerages";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, Suspense, useState, useEffect } from "react";
import Link from 'next/link';
import { useAddPropertyUsage } from '@/components/manage-properties/onboarding/shell';
import Navbar from "../navbar";
import Sidebar from "../sidebar";
import { SidebarLoading } from "../sidebar/loading";
import { PageHeader, PageHeaderView, useStoredUserName } from "../header";
import { MobileTabBar, MobileTabBarView, MobileTopBar, MobileTopBarView } from "../mobile-shell";
import { PageState, usePageState } from "./page-state";
import { PageSkeleton } from "@/components/skeletons/pages";
import { pageMetaFor, NOT_FOUND } from "@/lib/page-meta";


/** Pages that set their own padding (the dashboard's spacing differs on phones and desktop). */
const SELF_PADDED = ["/contractors", "/shield", "/dashboard", "/messages", "/profile", "/requiring-action", "/top-appreciating-properties", "/billing"];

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

/** Phones: a few pages have their own bar; the rest use the brand bar. */
function MobileBar({ pathname, notFound = false, topBar }: { pathname: string; notFound?: boolean; topBar: ReactNode }) {
    return pathname === "/shield" && !notFound ? <div className="md:hidden grid grid-cols-[1fr_auto_1fr] items-center px-4 py-3 border-b border-surface-border bg-surface text-ink"><Link href="/profile" className="flex min-h-11 items-center text-sm text-ink-muted">&lsaquo; Profile</Link><span className="text-[17px] font-extrabold">Shield</span></div> : !notFound && ["/requiring-action", "/top-appreciating-properties", "/billing"].includes(pathname) ? <div className="md:hidden grid grid-cols-[1fr_auto_1fr] items-center px-4 py-3 border-b border-surface-border bg-surface text-ink"><Link href={pathname === "/billing" ? "/profile" : "/dashboard"} className="flex min-h-11 items-center text-sm text-ink-muted">&lsaquo; {pathname === "/billing" ? "Profile" : "Home"}</Link><h1 className="text-[17px] font-extrabold">{pathname === "/billing" ? "Plans & billing" : pathname === "/requiring-action" ? "Needs attention" : "Top appreciating"}</h1></div> : pathname === "/manage-properties/add-properties" ? <div className="md:hidden grid grid-cols-[1fr_auto_1fr] items-center px-4 py-4 border-b border-surface-border bg-surface text-ink"><Link href="/manage-properties" className="text-sm text-ink-muted">&lsaquo; Properties</Link><span className="text-[17px] font-extrabold">Add property</span></div> : topBar;
}

function mainClass(pathname: string, notFound = false): string {
    const background = pathname === "/manage-properties/add-properties"
        || notFound || SELF_PADDED.includes(pathname) || pathname.startsWith("/manage-properties") || pathname.startsWith("/properties")
        ? "bg-page" : "bg-[#F8F9FB] dark:bg-[#0f0f0f] px-4 md:px-6 lg:px-8 py-4";
    return `mobile-scroll relative flex-1 overflow-y-auto w-full ${background}`;
}

const frameClass = (pathname: string) => `flex flex-col h-screen supports-[height:100dvh]:h-dvh ${pathname === "/manage-properties/add-properties" ? "add-property-task" : ""}`;

/**
 * The signed-in frame while account access is checked (after login or a page refresh): the real menu
 * and header text, and the page's own skeleton. It requests nothing, so a brokerage administrator
 * who lands here never loads agent data.
 */
function LoadingFrame({ pathname }: { pathname: string }) {
    const user = useStoredUserName();
    const meta = pageMetaFor(pathname);
    if (meta === NOT_FOUND) return <div role="status" className="min-h-screen bg-page"><span className="sr-only">Checking account access…</span></div>;
    return (
        <div className={frameClass(pathname)} data-loading-frame>
            <p role="status" className="sr-only">Checking account access…</p>
            <div className="flex flex-1 overflow-hidden">
                <div className="hidden lg:block"><SidebarLoading pathname={pathname} userName={user.fullName} /></div>
                <div className="flex-1 flex flex-col overflow-hidden">
                    <MobileBar pathname={pathname} topBar={<MobileTopBarView meta={meta} user={user} />} />
                    <div className="desktop-task-header hidden md:contents">
                        <PageHeaderView meta={meta} user={user} isProfilePage={pathname === "/profile"} />
                    </div>
                    <main className={mainClass(pathname)}><PageSkeleton pathname={pathname} /></main>
                    {pathname !== "/manage-properties/add-properties" && <MobileTabBarView pathname={pathname} />}
                </div>
            </div>
        </div>
    );
}

const Layout = ({ children }: LayoutProps) => {
    const [notFound, setNotFound] = useState(false);
    return <PageState.Provider value={{ notFound, setNotFound }}><AppLayout>{children}</AppLayout></PageState.Provider>;
};

const AppLayout = ({ children }: LayoutProps) => {
    const { notFound } = usePageState();
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [agentAccess, setAgentAccess] = useState<{ path: string; userId: string | null; status: "allowed" | "public" | "error" } | null>(null);
    const [accessAttempt, setAccessAttempt] = useState(0);
    const pathname = usePathname();
    const router = useRouter();

    // Auth and landing pages should bypass the sidebar/navbar layout
    const brokerArea = pathname === "/broker" || pathname.startsWith("/broker/");
    const isAuthPage = brokerArea || ["/forgot-password", "/login", "/signup", "/", "/landing-page"].includes(pathname) || pathname === "/sign-up" || pathname.startsWith("/sign-up/");

    useEffect(() => {
        if (isAuthPage) return;
        let live = true;
        const timer = window.setTimeout(() => {
            if (!isAuthenticated()) {
                if (notFound || pageMetaFor(pathname) === NOT_FOUND) {
                    setAgentAccess({ path: pathname, userId: null, status: "public" });
                } else {
                    router.replace(loginUrlFor(window.location.pathname + window.location.search));
                }
                return;
            }
            const userId = getCurrentUserId();
            getBrokerContext().then(membership => {
                if (!live) return;
                if (membership?.can_manage) router.replace("/broker");
                else setAgentAccess({ path: pathname, userId, status: "allowed" });
            }, () => {
                if (live) setAgentAccess({ path: pathname, userId, status: "error" });
            });
        }, 0);
        return () => { live = false; window.clearTimeout(timer); };
    }, [pathname, isAuthPage, notFound, router, accessAttempt]);

    if (isAuthPage) return <>{children}</>;

    // "allowed" belongs to the user, not the page: the shell stays up while moving between pages, and the
    // effect above still re-checks each one. "public" and "error" only describe the page they were set for.
    const currentAccess = agentAccess?.userId === getCurrentUserId() && (agentAccess.status === "allowed" || agentAccess.path === pathname)
        ? agentAccess.status : null;
    if (currentAccess === "public") return <>{children}</>;
    if (currentAccess === "error") return <main className="p-6" role="alert">
        Could not check account access. <button className="min-h-11 underline" onClick={() => {
            setAgentAccess(null);
            setAccessAttempt(value => value + 1);
        }}>Try again</button>
    </main>;
    if (currentAccess !== "allowed") return <LoadingFrame pathname={pathname} />;

    const toggleSidebar = () => setIsSidebarOpen(open => !open);

    return (
        <CapabilitiesProvider key={getCurrentUserId() ?? "anonymous"}>
        <div className={frameClass(pathname)}>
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
                    <MobileBar pathname={pathname} notFound={notFound} topBar={<MobileTopBar meta={notFound ? NOT_FOUND : pageMetaFor(pathname)} hideHeading={notFound} />} />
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
                    <main className={mainClass(pathname, notFound)}>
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

