import { Backdrop } from "@hx/ui/effects/backdrop";
import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@hx/ui/ui/card";
import { Inbox, KeyRound, Link2, Mailbox, ShieldCheck, Zap } from "lucide-react";
import React from "react";
import { Link } from "react-router-dom";
import { BrandLayout } from "./impl/brand/BrandLayout";
import { privacyPath } from "./impl/brand/i18n";
import { useBrandLang } from "./impl/brand/useBrandLang";

const Section: React.FC<{
  id: string;
  title: string;
  desc: string;
  children: React.ReactNode;
}> = ({ id, title, desc, children }) => (
  <section id={id} className="scroll-mt-16 border-t px-6 py-16">
    <div className="mx-auto max-w-[1080px]">
      <h2 className="mb-2.5 text-3xl font-bold tracking-tight">{title}</h2>
      <p className="mb-10 max-w-[640px] text-muted-foreground">{desc}</p>
      {children}
    </div>
  </section>
);

const NoticeCard: React.FC<{ badge: string; children: React.ReactNode }> = ({
  badge,
  children,
}) => (
  <Card className="flex-row items-start gap-4 p-7">
    <Badge variant="outline" dot="success" className="shrink-0">
      {badge}
    </Badge>
    <div className="text-sm text-muted-foreground">{children}</div>
  </Card>
);

/**
 * 首页只用令牌与 @hx/ui 部件
 * .agents/notes/implemented/architecture/2026-12-29-web-overview-public-pages-hx-ui.md
 */
export const Home: React.FC = () => {
  const { lang, dict, setLang } = useBrandLang();
  const iconProps = { size: 20, strokeWidth: 1.8 };
  const features: Array<{ icon: React.ReactNode; title: string; desc: string }> = [
    { icon: <Inbox {...iconProps} />, title: dict.f1Title, desc: dict.f1Desc },
    { icon: <KeyRound {...iconProps} />, title: dict.f2Title, desc: dict.f2Desc },
    { icon: <Zap {...iconProps} />, title: dict.f3Title, desc: dict.f3Desc },
    { icon: <Link2 {...iconProps} />, title: dict.f4Title, desc: dict.f4Desc },
    { icon: <Mailbox {...iconProps} />, title: dict.f5Title, desc: dict.f5Desc },
    { icon: <ShieldCheck {...iconProps} />, title: dict.f6Title, desc: dict.f6Desc },
  ];
  const steps = [
    { num: "1", title: dict.howS1Title, desc: dict.howS1Desc },
    { num: "2", title: dict.howS2Title, desc: dict.howS2Desc },
    { num: "3", title: dict.howS3Title, desc: dict.howS3Desc },
  ];

  return (
    <BrandLayout dict={dict} lang={lang} onLangChange={setLang}>
      <main>
        <section className="relative isolate overflow-hidden px-6 pt-24 pb-20 text-center">
          <Backdrop variant="glow" className="-z-10" />
          <Backdrop variant="grid" className="-z-10 opacity-60" />
          <div className="mx-auto max-w-[1080px]">
            <Badge variant="outline" className="mb-6 bg-card px-3.5 py-1.5 text-[13px]">
              {dict.heroEyebrow}
            </Badge>
            <h1 className="mb-4 text-[clamp(44px,8vw,72px)] leading-[1.08] font-extrabold tracking-tight">
              HX-Email<span className="text-brand">.</span>
            </h1>
            <p className="mx-auto mb-9 max-w-[680px] text-lg text-muted-foreground">
              {dict.heroSubtitle}
            </p>
            <p className="mx-auto mt-5 max-w-[720px] text-sm leading-7 text-muted-foreground">
              {dict.heroGoogle}
            </p>
            <div className="mt-9 flex flex-wrap justify-center gap-3.5">
              <Button asChild size="lg" variant="shimmer">
                <Link to="/login">{dict.heroCta}</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to={privacyPath(lang)}>{dict.heroPrivacy}</Link>
              </Button>
            </div>
          </div>
        </section>

        <Section id="features" title={dict.featuresTitle} desc={dict.featuresDesc}>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <Card
                key={feature.title}
                effect="spotlight"
                className="transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transform-none"
              >
                <CardHeader>
                  <div className="mb-2 inline-flex size-[42px] items-center justify-center rounded-lg bg-brand-soft text-brand">
                    {feature.icon}
                  </div>
                  <CardTitle className="text-[17px]">{feature.title}</CardTitle>
                  <CardDescription className="leading-relaxed">{feature.desc}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </Section>

        <Section id="data" title={dict.dataTitle} desc={dict.dataDesc}>
          <NoticeCard badge={dict.dataBadge}>
            <p>{dict.dataP1}</p>
            <ul className="mt-2.5 list-disc pl-5">
              <li>{dict.dataL1}</li>
              <li>{dict.dataL2}</li>
              <li>{dict.dataL3}</li>
            </ul>
          </NoticeCard>
        </Section>

        <Section id="how" title={dict.howTitle} desc={dict.howDesc}>
          <div className="grid gap-5 sm:grid-cols-3">
            {steps.map((step) => (
              <Card key={step.num}>
                <CardContent>
                  <div className="mb-2.5 text-[28px] font-extrabold text-brand">{step.num}</div>
                  <h3 className="mb-2 text-base font-semibold">{step.title}</h3>
                  <p className="text-sm text-muted-foreground">{step.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </Section>

        <Section id="privacy" title={dict.privacyTitle} desc={dict.privacyDesc}>
          <NoticeCard badge={dict.privacyBadge}>
            <p>
              {dict.privacyP}{" "}
              <Button asChild variant="link" className="h-auto p-0">
                <Link to={privacyPath(lang)}>{dict.privacyLink}</Link>
              </Button>
            </p>
          </NoticeCard>
        </Section>
      </main>
    </BrandLayout>
  );
};
