"use client";
import { CapabilitiesProvider } from "@/components/billing/capabilities";
import { getCurrentUserId } from "@/lib/api";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, Suspense, useState, useEffect } from "react";
import Navbar from "../navbar";
import Sidebar from "../sidebar";
import { PageHeader } from "../header";
import { getStoredUserInfo, isAuthenticated, loginUrlFor } from "@/lib/api";


interface LayoutProps {
    children: ReactNode;
}

/** A saved draft (?draft=) is the review step, so the shared header names it and returns to the drafts list. */
function AddPropertyHeader({ onToggleSidebar }: { onToggleSidebar: () => void }) {
    const draft = useSearchParams().get("draft");
    return (
        <PageHeader
            title={draft ? "Review Property" : "Add Property"}
            showBack={true}
            backHref={draft ? "/manage-properties?status=Draft" : "/manage-properties"}
            onToggleSidebar={onToggleSidebar}
        />
    );
}

const Layout = ({ children }: LayoutProps) => {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [userName, setUserName] = useState<string | null>(null);
    const [isCheckingAuth, setIsCheckingAuth] = useState(true);
    const pathname = usePathname();
    const router = useRouter();

    // Auth and landing pages should bypass the sidebar/navbar layout
    const isAuthPage = ["/broker/login", "/broker/signup", "/broker/invitation"].includes(pathname) || pathname === "/login" || pathname === "/signup" || pathname === "/" || pathname === "/landing-page";

    useEffect(() => {
        if (!isAuthPage && !isAuthenticated()) {
            // Come back to this exact page (e.g. the monthly SMS link) after logging in.
            const returnPath = window.location.pathname + window.location.search;
            router.replace(pathname.startsWith("/broker") && pathname !== "/broker/register" ? `/broker/login?next=${encodeURIComponent(returnPath)}` : loginUrlFor(returnPath));
        } else {
            setIsCheckingAuth(false);
        }
    }, [pathname, isAuthPage, router]);

    // Get user name for welcome message
    useEffect(() => {
        const userInfo = getStoredUserInfo();
        if (userInfo.name) {
            const firstName = userInfo.name.split(' ')[0];
            setUserName(firstName);
        }
    }, []);

    if (isAuthPage) {
        return <>{children}</>;
    }

    if (isCheckingAuth) {
        return null;
    }

    const handleAddProperty = () => {
        // Add your property creation logic here
        console.log("Add new property clicked");
    };

    return (
        <CapabilitiesProvider key={getCurrentUserId() ?? "anonymous"}>
        <div className="flex flex-col h-screen">
            <div className="flex flex-1 overflow-hidden">
                {/* Sidebar - hidden on mobile */}
                <div className="hidden lg:block">
                    <Sidebar />
                </div>

                {/* Mobile sidebar overlay */}
                {isSidebarOpen && (
                    <>
                        <div
                            className="fixed inset-0 bg-black/50 z-40 lg:hidden"
                            onClick={() => setIsSidebarOpen(false)}
                        />
                        <div className="fixed left-0 top-0 bottom-0 z-50 lg:hidden">
                            <Sidebar onClose={() => setIsSidebarOpen(false)} />
                        </div>
                    </>
                )}

                <div className="flex-1 flex flex-col overflow-hidden">
                    {/* Dashboard - Welcome message, no back button */}
                    {pathname === "/dashboard" ? (
                        <PageHeader
                            title={userName ? `Welcome Back, ${userName}!` : "Welcome Back!"}
                            showBack={false}
                            actionLabel="Add New Property"
                            actionHref="/manage-properties/add-properties"
                            onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
                            showProfileSection={true}
                        />
                    ) : pathname === "/" ? (
                        <Navbar onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} />
                    ) : pathname === "/profile" || pathname?.startsWith("/profile/") ? (
                        <PageHeader
                            title="Profile"
                            showBack={true}
                            onBack={() => router.back()}
                            actionLabel="Add New Property"
                            actionHref="/manage-properties/add-properties"
                            onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
                        />
                    ) : pathname === "/manage-properties/add-properties" ? (
                        <Suspense fallback={<PageHeader title="Add Property" showBack={true} backHref="/manage-properties" onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} />}>
                            <AddPropertyHeader onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} />
                        </Suspense>
                    ) : pathname === "/messages" ? (
                        <PageHeader
                            title="Messages"
                            showBack={false}
                            actionLabel="Add New Property"
                            actionHref="/manage-properties/add-properties"
                            onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
                        />
                    ) : pathname?.startsWith("/messages/") ? (
                        <PageHeader
                            title="Messages"
                            showBack={true}
                            onBack={() => router.back()}
                            onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
                        />
                    ) : pathname === "/manage-properties" || pathname?.startsWith("/manage-properties") ? (
                        <PageHeader
                            title="Manage Properties"
                            showBack={false}
                            actionLabel="Add New Property"
                            actionHref="/manage-properties/add-properties"
                            onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
                        />
                    ) : (
                        <PageHeader
                            title="Viano Systems"
                            showBack={true}
                            onBack={() => router.back()}
                            onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
                        />
                    )}
                    <main className={`flex-1 overflow-y-auto w-full ${pathname === "/manage-properties/add-properties"
                        ? "bg-white dark:bg-[#1a1a1a]"
                        : "bg-[#F8F9FB] dark:bg-[#0f0f0f] px-4 md:px-6 lg:px-8 py-4"}`}>
                        {children}
                    </main>
                </div>
            </div>
        </div>
        </CapabilitiesProvider>
    );
};

export default Layout;

