import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  SITE_NAME,
  GITHUB_URL,
  UPSTREAM_URL,
  CAIB_DATASET_URL,
  DATA_LICENSE_URL,
  MAINTAINER_NAME,
  MAINTAINER_URL,
} from "@/config/constants";

export const metadata: Metadata = {
  title: "Avís legal i privacitat",
  description: `Avís legal, origen de les dades i protecció de dades personals de ${SITE_NAME}.`,
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8 space-y-3 text-gray-700">
      <h2 className="text-xl font-bold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

function A({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
      {children}
    </a>
  );
}

export default function LegalPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold text-gray-900 mb-6">Avís legal i privacitat</h1>

      <Section title="Responsable del web">
        <p>
          {SITE_NAME} és un projecte independent, no oficial i sense ànim de lucre, mantingut per{" "}
          <A href={MAINTAINER_URL}>{MAINTAINER_NAME}</A>. No té cap vinculació amb el Govern de les Illes
          Balears.
        </p>
      </Section>

      <Section title="Origen i límits de les dades">
        <p>
          Font: <A href={CAIB_DATASET_URL}>concessions de subvencions del Govern de les Illes Balears</A>,
          publicades amb llicència <A href={DATA_LICENSE_URL}>Creative Commons Reconeixement (CC BY)</A>. Les
          dades s&apos;han reorganitzat, agregat i anonimitzat; el Govern no hi dona suport ni n&apos;és
          responsable.
        </p>
        <p>
          Poden contenir errors o estar incompletes, i l&apos;import concedit pot no coincidir amb el pagat.
          La informació oficial és la de la font.
        </p>
      </Section>

      <Section title="Persones físiques: dades anonimitzades">
        <p>
          No publiquem el nom, el NIF ni el codi de concessió de les persones físiques beneficiàries. Els eliminem abans de
          publicar les dades, com exigeix l&apos;article 7.7 del{" "}
          <A href="https://www.boe.es/buscar/act.php?id=BOE-A-2019-4671#a7">Reial decret 130/2019</A> a qui
          reutilitza aquesta informació. Només en queden les dades de l&apos;ajut: convocatòria, bases, departament, instrument, data i import.
        </p>
        <p>
          Sí que mostrem el nom i el NIF de les entitats amb personalitat jurídica plena (per exemple, SL, SA,
          fundacions o administracions). Les comunitats de béns, herències jacents (NIF E) i societats civils
          (NIF J) també s&apos;anonimitzen perquè sovint inclouen noms de persones físiques. Si detectes
          qualsevol dada personal residual, pots demanar que la retirem.
        </p>
      </Section>

      <Section title="Càrrecs societaris (BORME)">
        <p>
          Quan la cerca de persones està activa, mostra càrrecs de societats publicats al Butlletí Oficial del
          Registre Mercantil i els relaciona amb les subvencions d&apos;aquestes entitats. Hi pot haver persones amb el mateix nom.
          La finalitat i la base jurídica són el control ciutadà i l&apos;interès legítim (article 6.1.f del
          RGPD). Aquestes pàgines no s&apos;indexen i pots oposar-t&apos;hi.
        </p>
      </Section>

      <Section title="Els teus drets">
        <p>
          Si creus que hi apareix alguna dada personal teva, pots demanar-ne l&apos;accés, la rectificació, la
          supressió o oposar-t&apos;hi. Contacta amb el responsable a través del seu{" "}
          <A href={MAINTAINER_URL}>perfil de GitHub</A> o obre una{" "}
          <A href={`${GITHUB_URL}/issues`}>incidència</A>. Les incidències són públiques: no hi escriguis
          dades personals, només demana que et contactem. També pots reclamar a
          l&apos;<A href="https://www.aepd.es">Agència Espanyola de Protecció de Dades</A>.
        </p>
      </Section>

      <Section title="Visitants del web">
        <p>
          No hi ha registre, formularis ni publicitat. Vercel allotja el web i en mesura l&apos;ús de forma
          agregada amb Vercel Analytics, i pot tractar dades tècniques com l&apos;adreça IP fora de la Unió
          Europea amb les garanties que descriu la seva{" "}
          <A href="https://vercel.com/legal/privacy-policy">política de privacitat</A>. La base jurídica és
          l&apos;interès legítim de mantenir i protegir el servei (article 6.1.f del RGPD).
        </p>
      </Section>

      <Section title="Codi font">
        <p>
          Aquest web és una versió modificada de <A href={UPSTREAM_URL}>contractes.cat</A>, amb llicència GNU
          AGPL v3. El <A href={GITHUB_URL}>codi d&apos;aquesta versió</A> és públic. Els autors originals no
          són responsables d&apos;aquest web.
        </p>
      </Section>

      <p className="text-sm text-gray-500">Darrera actualització d&apos;aquest avís: 27 de desembre de 2026.</p>
    </div>
  );
}
