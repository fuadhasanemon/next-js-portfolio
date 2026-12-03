import SectionHeading from "@/components/SectionHeading";
import Seo from "@/components/Seo";
import TechStack from "@/components/TechStack";
import { useRevealGroup } from "@/hooks/useReveal";

const Tech = () => {
  const revealRef = useRevealGroup();

  return (
    <>
      <Seo
        title="Tech"
        description="The languages, frameworks and tools Fuad Hasan Emon builds with day to day - React, Next.js, TypeScript, Node.js, AWS and more."
        path="/tech"
      />

      <div ref={revealRef} className="shell pb-28 pt-36 sm:pt-40">
        <SectionHeading
          as="h1"
          align="left"
          eyebrow="Toolkit"
          title="Tech stack"
          lead="The tools I build with, laid out the way they fit together in a product: from the screen people use down to the servers it runs on. Pick any tool to see where I've used it."
        />

        <div className="mt-16 sm:mt-20">
          <TechStack />
        </div>
      </div>
    </>
  );
};

export default Tech;
