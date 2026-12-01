import { useQuery } from "@tanstack/react-query";
import { Link, useHydrated, useLocation, useRouteContext } from "@tanstack/react-router";
import {
  Heart,
  LayoutDashboard,
  LogIn,
  LogOut,
  Package,
  Truck,
  User,
  UserPlus,
} from "lucide-react";
import { type MouseEvent, type PointerEvent, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useOnlyPopover } from "@/lib/use-only-popover";
import { type Account, accountQuery } from "../queries";
import { returnPath } from "../redirect";
import { useSignOut } from "./account-shell";

/** Staff and Owner share the storefront session but are not Shoppers. */
type Who =
  | { kind: "unknown" | "guest" }
  | { kind: "staff"; name: string }
  | {
      kind: "customer";
      account: Account;
    };

function useWho(): Who {
  const me = useRouteContext({ from: "__root__", select: (c) => c.me });
  const { data } = useQuery(accountQuery);
  // The server may already hold the account answer when the browser does not yet.
  const hydrated = useHydrated();
  if (me) return { kind: "staff", name: me.name || me.email };
  if (!hydrated || data === undefined) return { kind: "unknown" };
  return data ? { kind: "customer", account: data } : { kind: "guest" };
}

const triggerClass =
  "flex h-10 min-w-10 items-center justify-center gap-2 px-2 transition-colors hover:text-primary";
const itemClass = "flex w-full items-center gap-2 px-4 py-2 text-left hover:bg-accent";
const itemIcon = "size-4 shrink-0";
const divider = <hr className="my-2 border-border" />;

/**
 * The header's account icon, with two lines beside it for someone signed in: a link that
 * also opens the Account menu. A mouse opens it by hovering and a click follows the link;
 * a tap opens it instead; keyboard focus opens it and Enter follows the link. Nothing
 * opens until we know who is looking.
 */
export function AccountMenu() {
  const who = useWho();
  const redirect = useLocation({ select: returnPath });
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLAnchorElement>(null);
  /** The press under way: its input, and whether the menu was open before it. */
  const press = useRef<{ type: string; wasOpen: boolean } | null>(null);
  const panelId = useId();
  const shown = open && who.kind !== "unknown";
  useOnlyPopover(shown, () => setOpen(false));

  // A tap elsewhere closes it; touch screens have no pointer to move away.
  useEffect(() => {
    if (!shown) return;
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Focus first: focusing the icon opens the menu, and closing must win.
      if (root.current?.contains(document.activeElement)) trigger.current?.focus();
      setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", onEscape);
    };
  }, [shown]);

  const hover = (next: boolean) => (e: PointerEvent) => {
    if (e.pointerType === "mouse") setOpen(next);
  };

  function onClick(e: MouseEvent) {
    const { type, wasOpen = false } = press.current ?? {};
    press.current = null;
    if ((type === "touch" || type === "pen") && who.kind !== "unknown") {
      e.preventDefault();
      // Not `!open`: the tap's own focus may have opened it already.
      setOpen(!wasOpen);
    } else setOpen(false);
  }

  const triggerProps = {
    ref: trigger,
    className: triggerClass,
    "aria-expanded": who.kind === "unknown" ? undefined : shown,
    "aria-controls": shown ? panelId : undefined,
    onClick,
    onPointerDown: (e: PointerEvent) => {
      press.current = { type: e.pointerType, wasOpen: shown };
    },
    onKeyDown: () => {
      press.current = null;
    },
    onFocus: (e: { currentTarget: Element }) => {
      // Not for a click or tap, which also focus the link.
      if (e.currentTarget.matches(":focus-visible")) setOpen(true);
    },
  };
  const icon = <User className="size-5 shrink-0" aria-hidden="true" />;
  const name =
    who.kind === "customer"
      ? who.account.name || who.account.email
      : who.kind === "staff"
        ? who.name
        : undefined;
  const title = who.kind === "staff" ? "Yönetim paneli" : "Hesabım";
  const nameLabel = name && (
    <span className="flex flex-col text-left leading-tight">
      <span className="text-xs">{title}</span>
      <span className="max-w-[18vw] truncate text-sm font-medium sm:max-w-40">{name}</span>
    </span>
  );

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hover and focus-out only; the link and menu items carry the actions
    <div
      ref={root}
      className="relative"
      onPointerEnter={hover(true)}
      onPointerLeave={hover(false)}
      onBlur={(e) => {
        // No related target means a tap or click on a browser that does not focus links.
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      {who.kind === "guest" ? (
        <Link to="/hesap/giris" search={{ redirect }} aria-label="Giriş yap" {...triggerProps}>
          {icon}
        </Link>
      ) : who.kind === "staff" ? (
        <Link to="/admin" aria-label={`Yönetim paneli, ${name}`} {...triggerProps}>
          {icon}
          {nameLabel}
        </Link>
      ) : (
        <Link to="/hesap" aria-label={name ? `Hesabım, ${name}` : "Hesabım"} {...triggerProps}>
          {icon}
          {nameLabel}
        </Link>
      )}
      {shown && (
        // biome-ignore lint/a11y/useKeyWithClickEvents: closes after a link or button, which the keyboard clicks too
        <nav
          id={panelId}
          aria-label="Hesap menüsü"
          className="absolute right-0 top-full z-30 w-56 rounded-md border border-border bg-card py-2 text-sm shadow-md"
          onClick={(e) => {
            if ((e.target as Element).closest("a, button")) setOpen(false);
          }}
        >
          <MenuItems who={who} redirect={redirect} />
        </nav>
      )}
    </div>
  );
}

function MenuItems({ who, redirect }: { who: Who; redirect: string | undefined }) {
  const signOut = useSignOut();
  const signOutItem = (
    <li>
      <button type="button" className={itemClass} onClick={() => void signOut()}>
        <LogOut className={itemIcon} aria-hidden="true" />
        Çıkış yap
      </button>
    </li>
  );
  const favorites = (
    <li>
      <Link to="/hesap/favoriler" className={itemClass}>
        <Heart className={itemIcon} aria-hidden="true" />
        Favorilerim
      </Link>
    </li>
  );

  if (who.kind === "staff")
    return (
      <ul>
        <li>
          <Link to="/admin" className={itemClass}>
            <LayoutDashboard className={itemIcon} aria-hidden="true" />
            Yönetim paneli
          </Link>
        </li>
        {signOutItem}
      </ul>
    );

  if (who.kind === "customer")
    return (
      <>
        <p className="truncate px-4 py-2 font-medium">{who.account.name || who.account.email}</p>
        <ul>
          <li>
            <Link to="/hesap/siparisler" className={itemClass}>
              <Package className={itemIcon} aria-hidden="true" />
              Siparişlerim
            </Link>
          </li>
          {favorites}
        </ul>
        {divider}
        <ul>{signOutItem}</ul>
      </>
    );

  return (
    <>
      <div className="space-y-1 px-4 py-2">
        <Button asChild className="w-full">
          <Link to="/hesap/giris" search={{ redirect }}>
            <LogIn className={itemIcon} aria-hidden="true" />
            Giriş yap
          </Link>
        </Button>
        <Button asChild variant="outline" className="w-full">
          <Link to="/hesap/kayit">
            <UserPlus className={itemIcon} aria-hidden="true" />
            Üye ol
          </Link>
        </Button>
      </div>
      {divider}
      <ul>
        <li>
          <Link to="/siparis-takip" className={itemClass}>
            <Truck className={itemIcon} aria-hidden="true" />
            Sipariş takibi
          </Link>
        </li>
        {favorites}
      </ul>
    </>
  );
}
