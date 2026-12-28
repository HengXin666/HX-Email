import { Alert, AlertDescription } from "@hx/ui/ui/alert";
import React from "react";
import { CONTACT_EMAIL } from "./i18n";
import type { LegalSection } from "./privacyContent";

interface LegalSectionsProps {
  sections: LegalSection[];
  contactLabel: string;
}

export const LegalSections: React.FC<LegalSectionsProps> = ({ sections, contactLabel }) => (
  <>
    {sections.map((section, index) => (
      <section key={section.heading}>
        <h2 className="mt-9 mb-3 text-xl font-semibold text-foreground">{section.heading}</h2>
        {section.paragraphs?.map((paragraph) => (
          <p key={paragraph} className="mb-3.5">
            {paragraph}
          </p>
        ))}
        {section.list && (
          <ul className="mb-3.5 list-disc pl-[22px]">
            {section.list.map((item) => (
              <li key={item} className="mb-1.5">
                {item}
              </li>
            ))}
          </ul>
        )}
        {section.highlight && (
          <Alert variant="info" className="mb-3.5">
            <AlertDescription>{section.highlight}</AlertDescription>
          </Alert>
        )}
        {index === sections.length - 1 && (
          <p>
            {contactLabel}{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="text-brand underline-offset-4 hover:underline"
            >
              {CONTACT_EMAIL}
            </a>
          </p>
        )}
      </section>
    ))}
  </>
);
