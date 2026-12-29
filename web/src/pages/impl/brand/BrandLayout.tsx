import { Button } from "@hx/ui/ui/button";
import React, { type ReactNode, useEffect } from "react";
import { Link } from "react-router-dom";
import { type BrandDict, type BrandLang, CONTACT_EMAIL, privacyPath, termsPath } from "./i18n";

interface BrandLayoutProps {
  dict: BrandDict;
  lang: BrandLang;
  onLangChange: (lang: BrandLang) => void;
  title?: string;
  showLangSwitch?: boolean;
  showFeaturesLink?: boolean;
  children: ReactNode;
}

const NAV_LINK = "text-muted-foreground transition-colors hover:text-foreground";

const LangSwitch: React.FC<{
  lang: BrandLang;
  onLangChange: (lang: BrandLang) => void;
}> = ({ lang, onLangChange }) => (
  <span className="flex items-center gap-0.5 rounded-full border p-0.5">
    {(["zh", "en"] as const).map((code) => (
      <Button
        key={code}
        type="button"
        size="xs"
        variant={lang === code ? "default" : "ghost"}
        className="rounded-full px-2.5"
        aria-pressed={lang === code}
        onClick={() => onLangChange(code)}
      >
        {code === "zh" ? "中文" : "EN"}
      </Button>
    ))}
  </span>
);

export const BrandLayout: React.FC<BrandLayoutProps> = ({
  dict,
  lang,
  onLangChange,
  title = "HX-Email",
  showLangSwitch = true,
  showFeaturesLink = true,
  children,
}) => {
  useEffect(() => {
    document.title = title;
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", dict.metaDescription);
  }, [title, dict.metaDescription]);

  return (
    <div className="h-screen overflow-y-auto bg-background text-foreground antialiased">
      <header className="sticky top-0 z-20 border-b bg-background/80 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1080px] items-center justify-between gap-4 px-6">
          <Link
            to="/home"
            className="flex items-center gap-2 whitespace-nowrap text-xl font-bold tracking-wider"
          >
            <img className="h-7 w-7 rounded-md" src="/icon-192.png" alt="" width="28" height="28" />
            <span className="text-brand">HX-Email</span>
          </Link>
          <nav
            className="flex items-center gap-4 text-sm"
            aria-label={lang === "zh" ? "主导航" : "Main navigation"}
          >
            {/* 窄屏只留语言切换, 这三个链接页脚都有 */}
            <Link to="/home" className={`hidden sm:inline ${NAV_LINK}`}>
              {dict.navHome}
            </Link>
            {showFeaturesLink && (
              <a href="#features" className={`hidden sm:inline ${NAV_LINK}`}>
                {dict.navFeatures}
              </a>
            )}
            <Link to={privacyPath(lang)} className={`hidden sm:inline ${NAV_LINK}`}>
              {dict.navPrivacy}
            </Link>
            <Link to={termsPath(lang)} className={`hidden sm:inline ${NAV_LINK}`}>
              {dict.navTerms}
            </Link>
            <Link to="/login" className={`hidden sm:inline ${NAV_LINK}`}>
              {dict.navConsole}
            </Link>
            {showLangSwitch && <LangSwitch lang={lang} onLangChange={onLangChange} />}
          </nav>
        </div>
      </header>
      {children}
      <footer className="border-t py-9">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-between gap-3 px-6 text-[13px] text-muted-foreground">
          <span>© {new Date().getFullYear()} HX-Email. All rights reserved.</span>
          <span className="flex flex-wrap gap-4">
            <Link to="/home" className={NAV_LINK}>
              {dict.footerHome}
            </Link>
            <Link to={privacyPath(lang)} className={NAV_LINK}>
              {dict.footerPrivacy}
            </Link>
            <Link to={termsPath(lang)} className={NAV_LINK}>
              {dict.footerTerms}
            </Link>
            <a href={`mailto:${CONTACT_EMAIL}`} className={NAV_LINK}>
              {CONTACT_EMAIL}
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
};
