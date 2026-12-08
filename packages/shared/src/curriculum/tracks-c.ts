import type { CurriculumTrackContent } from "../curriculum-types";

export const TRACKS_C: CurriculumTrackContent[] = [
  // ---------------------------------------------------------------------------
  // Branding and design
  // ---------------------------------------------------------------------------
  {
    careerPathId: "branding-design",
    coreSkillDomain: "Generative design systems for brand, image, layout and video",
    tools: ["ChatGPT or Claude", "Midjourney or another image model", "Figma", "An AI video tool"],
    workflow: [
      {
        id: "design-style-references",
        title: "Style References and Brand Prompts",
        summary:
          "Turn written brand guidelines into a reusable prompt block and a licensed set of style references that keep AI-generated assets on brand.",
        minutes: 47,
        skills: [
          "Translating brand guidelines into prompts",
          "Building style reference sets",
          "Testing style consistency",
          "Checking image rights and licences",
        ],
        legacyTitles: ["Style-consistent Training"],
        lesson: {
          idea: [
            "Image and video models do not know your brand. They respond to words and reference images, so a brand that only lives in a guidelines PDF gets generic output. The work is to translate the guidelines into a prompt system: a fixed style block (palette, light, composition, texture, what to avoid) that every prompt reuses, plus a slot for the subject that changes.",
            "Style references carry what words cannot. Most current image tools accept reference images that steer the look or keep a character consistent. Choose a small set you own or have licensed, write down what each one contributes, and store them next to the prompt block so anyone on the team starts from the same place.",
            "Consistency is tested, not assumed. Run the same block across very different subjects and score where the style drifts; when it breaks, tighten the descriptor that failed rather than adding more adjectives. Give the block a version number so every asset can be traced back to the prompt that made it.",
            "Rights come before beauty. Use references you created, own or licensed, do not prompt in the name of a living artist or with another brand's marks, and check both the image tool's terms for commercial use and your company's policy on AI-generated assets. A short provenance log (tool, prompt version, references, date) answers the question a client or legal team will eventually ask.",
          ],
          terms: [
            { term: "Style block", meaning: "A fixed piece of prompt text describing the brand look that is reused in every generation, with only the subject changing." },
            { term: "Style reference", meaning: "An image given to the model alongside the prompt to steer colour, texture or composition toward a known look." },
            { term: "Exclusion list", meaning: "The things that must not appear (colours, surfaces, clichés, marks), written as a negative prompt or explicit instructions." },
            { term: "Drift", meaning: "How far an output moves away from the intended style when the subject or setting changes." },
            { term: "Provenance log", meaning: "A record of which tool, prompt version and references produced each asset, kept for rights and audit questions." },
          ],
          example:
            'Example: Fernhill Tea, a made-up tea brand, has guidelines that say "warm, handmade, morning light". The designer turns this into a style block naming a muted green and cream palette, soft side light, paper texture and an exclusion list (glossy plastic, neon, stock-photo smiles). Five test images of different subjects hold the palette, but two drift into glossy product shots, so the designer adds "matte surfaces, no reflections" and re-runs those two.',
          mistakes: [
            "Piling adjectives into the prompt makes output vaguer; name concrete, checkable properties such as palette, light direction and texture instead.",
            "Using a famous artist or another brand as the style shortcut creates rights risk and off-brand work; describe the qualities you want in your own words and use references you own.",
            "Judging consistency from one lucky image hides drift; test the block across at least five different subjects before calling it ready.",
          ],
        },
        playbook: {
          why: "One good image is luck; a style the whole team can reproduce is a system. This module turns your brand guidelines into a prompt block and reference set, then proves it holds across subjects.",
          expectedOutput:
            "A brand prompt system doc: a style profile, a versioned style block with exclusions, a referenced image set with rights notes, and a five-subject consistency test with drift scores.",
          proofChecklist: [
            "Paste the style profile extracted from your guidelines and references.",
            "Paste the versioned style block, the exclusion list and the five test prompts.",
            "Attach the consistency grid with your drift scores and rights notes.",
          ],
          steps: [
            'Collect the source material (7 min). Gather your brand guidelines (or a public brand guide if you have no access) and 3-5 reference images you created, own or have licensed. Remove anything confidential before pasting. Paste this prompt into ChatGPT or Claude with the images attached: "Act as my brand systems designer. From these guidelines and reference images, write a style profile another designer could follow: palette with named colours, light, composition habits, texture, typography mood, and what is clearly absent. Mark anything you inferred rather than read as [INFERRED]. Guidelines: [paste the relevant section]." Paste the profile into your evidence notes.',
            'Compress it into a style block (9 min). Prompt: "Turn this style profile into a reusable style block for image generation: [paste profile]. Output: a style block under 60 words written as concrete, checkable properties, an exclusion list, a [SUBJECT] slot, and a version label v1. Give me a strict version and a looser exploration version." Copy both versions into your evidence.',
            "Run the five-subject consistency test (12 min). In Midjourney or another image model, generate 5 images with the strict block and your style references, changing only the subject (a person, a product, an interior, a landscape, an abstract pattern). Keep every other setting fixed. Save each exact prompt and screenshot the five results as one grid.",
            'Score the drift and revise (9 min). Prompt: "Here are 5 outputs meant to share one style (attached): [attach grid]. Score each 1-5 on palette, light, texture and mood against this profile: [paste profile]. Name the descriptor that failed to hold each drift, then revise the style block to fix the two worst drifts and label it v2." Re-run the two weakest subjects with v2 and paste the scores and the v2 block as evidence.',
            "Check rights and log provenance (5 min). For each reference image, note where it came from and whether you may use it commercially. Read your image tool's terms on commercial use and check your company policy on AI-generated assets. Write a provenance line for each test image: tool, block version, references used, date. Paste the rights notes and log.",
            "Generate your brand prompt system (5 min). Ask the tutor to generate the brand prompt system doc from your pasted profile, style blocks, consistency scores and rights notes, written so a new teammate could produce on-brand images from it. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "midjourney"],
        },
      },
      {
        id: "design-campaign-images",
        title: "Image Generation for Campaigns",
        summary:
          "Take a real campaign brief to a selected, consistent and rights-checked image set, iterating and editing until each image passes a quality check.",
        minutes: 48,
        skills: [
          "Writing creative briefs for image generation",
          "Iterating and editing generated images",
          "Checking images for artefacts and consistency",
          "Selecting assets against a brief",
        ],
        legacyTitles: ["Image Synthesis"],
        lesson: {
          idea: [
            "Campaign images are judged as a set, not one at a time. A brief that names the audience, the single message, the formats and the mandatories gives you something to judge every image against, and it stops the session from turning into an endless search for a pretty picture.",
            "Generation is the first draft, editing is the craft. Current image tools let you regenerate a region, extend a canvas or change one element while keeping the rest. Plan for several rounds: change one variable per round, note what it fixed, and move to targeted edits once the composition is right.",
            "Every image needs a quality pass before anyone sees it. Look at hands, faces, text, logos, product details and anything that should be physically plausible, and compare the set side by side for colour, light and character consistency. Generated text inside images is often wrong, so add copy in a layout tool instead.",
            "Usage rights decide what ships. Confirm the tool's terms allow commercial use, avoid real people's likeness and other brands' marks, and keep the prompt and edit history for each final asset so the origin of every image can be shown.",
          ],
          terms: [
            { term: "Creative brief", meaning: "A one-page statement of audience, message, mood, formats and mandatories that every image is judged against." },
            { term: "Controlled variation", meaning: "A new prompt that changes exactly one variable, so you can tell what caused the difference." },
            { term: "Inpainting", meaning: "Regenerating a selected region of an image while keeping the rest unchanged." },
            { term: "Artefact", meaning: "A visible generation error such as extra fingers, warped text, melted objects or impossible shadows." },
          ],
          example:
            "Example: Brightway Bikes, a fictional shop, needs three images for a spring commuter campaign: a square social post, a wide web banner and a story format. The designer writes a brief, runs four rounds of prompts that each change one variable, then uses region editing to fix a warped wheel and a garbled sign. The final set shares one light direction and palette, and the brand name is added in Figma rather than generated.",
          mistakes: [
            "Changing several things between rounds makes it impossible to learn what worked; change one variable per round and write down the effect.",
            "Shipping images with generated text or logos invites errors and trademark trouble; leave text out of the prompt and add it in your layout tool.",
            "Picking favourites by taste alone drifts from the brief; score each candidate against the brief and the quality checklist before choosing.",
          ],
        },
        playbook: {
          why: "Image generation earns its place when it runs from a real brief to a selected, defensible set. This module takes one campaign need through brief, prompt system, iteration, editing and a quality check.",
          expectedOutput:
            "A campaign image set pack: the creative brief, the prompt history, three final images in different formats, and a quality and rights check for each.",
          proofChecklist: [
            "Paste the creative brief and the base prompt with its controlled variations.",
            "Paste the prompt and edit history with what each round fixed.",
            "Attach the three final images with the quality and rights check for each.",
          ],
          steps: [
            'Write the creative brief (7 min). Pick a real campaign need from your work, or a public brand you admire if you have none. Paste this prompt into ChatGPT or Claude: "Act as my creative director. I need images for [brand + campaign, one line]. Ask me up to 4 questions, then write a one-page brief: audience, single-minded message, mood, formats needed (for example square social, wide banner, vertical story), mandatories, and what to avoid." Paste the brief into your evidence notes.',
            'Build the prompt system (8 min). Prompt: "Using this brief and my brand style block, write an image prompt system: [paste brief + style block if you have one]. Output: one base prompt (subject, setting, composition, light, mood), 3 controlled variations that each change one variable, the aspect ratio for each format, and an exclusion list. Leave all text and logos out of the image." Copy the prompt system into your evidence.',
            "Generate and iterate (12 min). Run the base prompt and variations in Midjourney or another image model. Do at least 3 rounds; after each, write one line on what is off and change one thing. Save every prompt version and screenshot the strongest result per round.",
            "Fix with targeted edits (8 min). Take your two strongest candidates and use the tool's region editing, variation or extend features to fix specific problems (a hand, a background object, a crop for another format). Paste a note of each edit and what it fixed into your evidence notes. Produce the three formats from one consistent look.",
            'Run the quality check (7 min). Prompt: "Act as a picky art director. Here is the brief and my final three images (attached): [paste brief]. For each, check: artefacts (hands, faces, text, product details), brief fit, consistency of light and palette across the set, and anything that could raise a rights issue (real likeness, brand marks). Give pass or fix for each item." Fix what fails, confirm the image tool allows commercial use for your plan, and paste the check.',
            "Generate your campaign set pack (6 min). Ask the tutor to generate the campaign image set pack from your pasted brief, prompt history, edits and quality check, with the reasoning a client could follow. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "midjourney", "figma"],
        },
      },
      {
        id: "design-vector-layout",
        title: "Vector and Layout Generation",
        summary:
          "Generate icons, simple illustrations and layout variants with AI in or alongside Figma, then clean them up so they are ready for production.",
        minutes: 44,
        skills: [
          "Writing geometry specs for icon sets",
          "Generating and inspecting SVG",
          "Exploring layout variants with AI",
          "Preparing vector assets for production",
        ],
        legacyTitles: ["Vector Generation"],
        lesson: {
          idea: [
            "Vectors and layouts are systems before they are pictures. An icon set holds together because every icon follows the same grid, stroke, corner radius and metaphor style; a layout works because hierarchy and spacing follow rules. Write those rules down first, and the AI has something precise to follow.",
            "AI chat tools can write SVG code directly, and design tools including Figma now offer AI features for generating and rearranging layouts. Code output is useful because you can read it: you can see whether strokes match, whether paths are clean, and whether anything is embedded that should not be.",
            "Layout generation is best used for exploration. Ask for several genuinely different structures for a real asset, build or generate them in Figma, and compare them against the content and the brand grid. The value is seeing options quickly; the judgement about which one communicates best stays with you.",
            "Production means clean files. Before handing off, outline or normalise strokes as your team expects, remove stray points and hidden layers, name layers and components, check icons at small sizes, and check text and colour contrast in layouts.",
          ],
          terms: [
            { term: "Geometry spec", meaning: "The construction rules an icon set shares: grid size, stroke weight, corner radius, fill or outline, and allowed angles." },
            { term: "viewBox", meaning: "The SVG attribute that defines the coordinate space, so all icons in a set scale the same way." },
            { term: "Optical weight", meaning: "How heavy an icon looks to the eye, which can differ between icons even when stroke widths match." },
            { term: "Layout variant", meaning: "A different arrangement of the same content, changing hierarchy, grid or emphasis rather than just colours." },
          ],
          example:
            "Example: a designer at Lantern Health, a made-up clinic network, needs five outline icons for an appointment app. They write a spec (24 by 24 grid, 1.5 stroke, rounded joins), generate SVG in their AI chat tool, and paste it into Figma. A review shows the calendar icon is optically heavier than the rest, so they regenerate it with fewer inner lines and check all five at 16 pixels before export.",
          mistakes: [
            "Asking for icons without a geometry spec gives a mixed set; define grid, stroke and corners first and include them in every prompt.",
            "Exporting generated SVG without reading it can ship messy paths or embedded images; open the code, simplify it, and test it at the smallest size it will be used.",
            "Treating the first AI layout as the answer narrows the options too early; ask for clearly different structures and judge them against real content.",
          ],
        },
        playbook: {
          why: "Icons and layouts are where AI saves the most time and creates the most cleanup. This module gets you a consistent vector set and layout options you can actually hand to production.",
          expectedOutput:
            "A vector and layout pack: a geometry spec, five production-ready SVG icons, three layout variants for a real asset in Figma, and a cleanup checklist with what you fixed.",
          proofChecklist: [
            "Paste the geometry spec and the final SVG code for all five icons.",
            "Attach screenshots of the three layout variants built in Figma.",
            "Paste the consistency review and the cleanup checklist with what you fixed.",
          ],
          steps: [
            'Write the geometry spec (7 min). Choose five concepts your product or brand needs as icons. Paste this prompt into ChatGPT or Claude: "Act as my brand systems designer. I need a 5-icon set for [product + the 5 concepts]. Write a geometry spec: grid size, stroke weight, corner radius, line caps and joins, fill or outline, allowed angles, and metaphor style. Keep it short and checkable." Paste the spec into your evidence notes.',
            'Generate the icons as SVG (9 min). Prompt: "Generate SVG code for all 5 icons following this spec exactly: [paste spec + concepts]. Requirements: viewBox 0 0 24 24, the same stroke width everywhere, no embedded images, no text, minimal paths. Output each icon as its own code block." Paste the code into Figma or an SVG viewer to preview, then save the code in your evidence.',
            'Review and fix the set (9 min). Prompt: "Review these 5 icons against the spec: [paste spec + SVG code]. List inconsistencies in stroke, corners, optical weight or metaphor style, icon by icon, and say how each would read at 16 pixels." Regenerate the flagged icons, preview again at large and small sizes, and paste the review plus the fixed code.',
            'Explore three layout variants (11 min). Pick one real asset that needs a layout (a social post, an email header, a landing page hero) and its real copy. Prompt: "Propose 3 genuinely different layouts for this content: [paste copy + size + brand grid if any]. For each: grid, hierarchy order, where the image and icons sit, spacing rules, and the reason it would work for [audience]." Build the three in Figma, using its AI features or by hand, and screenshot them.',
            "Clean up for production (5 min). Go through a checklist: strokes handled the way your team expects (outlined or kept as strokes), no stray points or hidden layers, layers and components named, icons tested at the smallest size, text contrast checked in each layout. Paste the checklist with what you fixed.",
            "Generate your vector and layout pack (3 min). Ask the tutor to generate the vector and layout pack from your pasted spec, SVG code, review, layout notes and cleanup checklist, with usage notes another designer could extend. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "figma"],
        },
      },
      {
        id: "design-ai-video",
        title: "AI Video Production",
        summary:
          "Produce a short AI-assisted video from script and storyboard to generated clips, edit and captions, with disclosure and consent handled.",
        minutes: 47,
        skills: [
          "Scripting and storyboarding short video",
          "Writing shot prompts for video models",
          "Editing and captioning generated clips",
          "Handling disclosure and likeness consent",
        ],
        legacyTitles: ["Video AI"],
        lesson: {
          idea: [
            "AI video is storyboard-first work. Current video models produce short clips, so a good piece is planned as a sequence of shots, each with its own duration, camera move, subject and action. The script and storyboard decide the quality long before any generation runs.",
            "Shot prompts work best when they describe one clear action, one camera move and a consistent look. Reuse the same style wording and reference image across shots to keep characters and settings stable. Expect motion problems (morphing hands, objects that change shape) and plan a cheap fallback for each shot, such as a still with a slow zoom.",
            "The edit is where it becomes a video. Trim clips to their best seconds, set pacing to the script, add music you have rights to, and add captions so the piece works for viewers who watch without sound and is accessible.",
            "Honesty rules apply. Disclose AI-generated content where the platform or your company requires it, never generate a real person's face or voice without their written consent, and do not make footage that could be mistaken for a real event. Keep the prompts and source files so you can show how the piece was made.",
          ],
          terms: [
            { term: "Storyboard", meaning: "A shot-by-shot plan listing duration, framing, camera move, action and transition for each shot." },
            { term: "Shot prompt", meaning: "A text-to-video or image-to-video prompt describing one shot's subject, action, camera and style." },
            { term: "Image-to-video", meaning: "Generating a clip that starts from a still image you supply, which helps keep characters and settings consistent." },
            { term: "Likeness consent", meaning: "Written permission from a real person before their face, body or voice is generated or cloned." },
          ],
          example:
            "Example: Ondine Studio, a fictional yoga brand, wants a 20-second clip announcing a new class. The designer writes a three-beat script, storyboards five shots, and generates each from a still made with the brand style block so the room looks the same in every shot. One shot keeps warping the instructor's hands, so it becomes a slow push-in on a still, and the final edit carries captions and an AI-generated label.",
          mistakes: [
            "Generating shots before writing the script wastes credits on clips that do not fit; lock the script and storyboard first.",
            "Letting every shot use different style wording makes the piece look stitched together; reuse one style block and a starting image across shots.",
            "Using a real person's likeness or voice without written consent creates legal and trust problems; use fictional characters or get consent first.",
          ],
        },
        playbook: {
          why: "Short video is now part of most brand work, and AI can produce it quickly if the planning is sound. This module takes one real video need from script to a captioned, disclosed edit.",
          expectedOutput:
            "A video production pack: a script and storyboard with shot prompts, at least two generated shots with iteration notes, a captioned rough edit, and a disclosure and consent note.",
          proofChecklist: [
            "Paste the script and the storyboard with per-shot prompts.",
            "Attach the generated clips or screenshots with your iteration notes.",
            "Attach the captioned rough edit or its export link, plus the disclosure and consent note.",
          ],
          steps: [
            'Write the script (8 min). Pick a real 15-30 second video need. Paste this prompt into ChatGPT or Claude: "Act as my creative director. I need a 15-30 second video for [brand + goal]. Ask me up to 3 questions, then write: the single message, a three-beat script with voiceover or on-screen text per beat, the final frame, and the call to action." Paste the script into your evidence notes.',
            'Storyboard with shot prompts (8 min). Prompt: "Turn this script into a storyboard of 4-6 shots: [paste script + style block if you have one]. Per shot: duration, framing, one camera move, subject and action, transition, a shot prompt for a text-to-video or image-to-video tool, and a fallback if the shot fails (for example a still with a slow zoom). Keep the style wording identical across shots." Copy the storyboard into your evidence.',
            "Generate the key shots (12 min). Run the two most important shots in your AI video tool, starting from a still image where the tool allows it so the look stays consistent. Iterate each shot at least once and write down what broke (motion, morphing, consistency) and how you changed the prompt. Save the clips or screenshots and every prompt version.",
            "Edit and caption (10 min). Assemble the shots (and fallbacks) in any video editor. Trim to the script timing, add music you have rights to, and add captions for every spoken or key line. Check the captions against the script word by word. Export a rough cut and save its link in your evidence notes.",
            'Check disclosure and consent (5 min). Prompt: "Review this video plan for honesty risks: [paste script + storyboard]. Flag any real person, voice, brand mark or scene that could be mistaken for real footage, and list what disclosure the platform [name] and my company policy might require." Confirm you have written consent for any real likeness, add an AI-generated label where required, and paste the note.',
            "Generate your video production pack (4 min). Ask the tutor to generate the video production pack from your pasted script, storyboard, generation notes, edit and disclosure note. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "midjourney"],
        },
      },
    ],
    capstone: {
      id: "design-capstone",
      title: "Build a Generative Brand Kit",
      summary:
        "Combine your style block, references, image, layout and video workflows into one brand kit that a team can use to produce on-brand assets, tested on real generations.",
      minutes: 56,
      skills: [
        "Building a reusable prompt library",
        "Producing assets across formats",
        "Writing quality checklists for generated assets",
        "Documenting a design system for others",
      ],
      lesson: {
        idea: [
          "A generative brand kit is the design system for AI work. It packages the prompt library, the style references, the rules and the quality checklist so that anyone on the team, not just the person who wrote the prompts, can produce assets that look like the brand.",
          "The kit is proven by use. Generating a sample set across several formats shows whether the prompts travel from a square post to a banner to a short clip. Testing the quality checklist on fresh generations shows whether it actually catches the problems you care about, or whether it lets weak assets through.",
          "A kit without a usage guide gets used wrongly. One page that says when to use which prompt, what may be changed, how to check rights and who approves final assets is what turns a folder of prompts into something a team can rely on.",
        ],
        terms: [
          { term: "Prompt library", meaning: "A named, versioned set of prompts for each asset type, each with slots for the parts that change." },
          { term: "Quality checklist", meaning: "A short list of pass or fail checks every generated asset must clear before it is used." },
          { term: "Usage guide", meaning: "A one-page run book explaining how to use the kit, what not to change and who signs off." },
        ],
        example:
          "Example: the in-house designer at Pebble Coffee, a made-up roaster, builds a kit with a style block, six prompts (product still, lifestyle scene, icon, social layout, banner, five-second loop) and eight style references. They run the quality checklist on five fresh generations and find it misses warped cup handles, so they add a line for product shape and re-test.",
        mistakes: [
          "Building the kit only from your best past images hides its weak spots; test it on fresh generations made by following the kit exactly.",
          "Leaving the checklist vague (\"looks on brand\") means two people judge differently; write checks someone else could apply the same way.",
        ],
      },
      playbook: {
        why: "A kit that other people can use is the clearest proof you can run generative design as a system, not a set of one-off experiments.",
        expectedOutput:
          "A generative brand kit: a versioned prompt library, a style reference set with rights notes, a sample asset set in three formats, a quality checklist tested on five generations, and a one-page usage guide.",
        proofChecklist: [
          "Paste the prompt library with version labels and the style reference list with rights notes.",
          "Attach the sample asset set across three formats.",
          "Paste the quality checklist results for five generations and the one-page usage guide.",
        ],
        steps: [
          'Assemble the prompt library (10 min). Collect your style block and prompts from the earlier modules. Paste this prompt into ChatGPT or Claude: "Organise these prompts into a brand prompt library: [paste style block + prompts]. One entry per asset type (for example product image, lifestyle image, icon, social layout, short video shot). Per entry: name, version, the full prompt with [slots], what may change, what must not change, and the recommended tool." Paste the library into your evidence notes.',
          "Fix the style references (7 min). Choose 4-8 reference images you created, own or licensed. For each, write one line on what it contributes and its source and licence. Note which prompt entries use which references. Paste the list.",
          "Generate the sample asset set (12 min). Follow the library exactly, as a new teammate would, to produce assets in three formats (for example a social image, a banner layout built in Figma, and a short video shot). Do not tweak prompts outside the allowed slots. Save each asset with its prompt version.",
          'Write and test the quality checklist (12 min). Prompt: "Write a quality checklist for generated assets for this brand: [paste style profile + exclusions]. 8-12 pass or fail checks covering artefacts, brand fit, consistency, text, accessibility and rights. Each check must be specific enough that two people would agree." Generate five fresh assets from the library, apply the checklist to each, and record pass or fail per check. Where the checklist let a weak asset through, add or sharpen a check and re-run it.',
          'Write the usage guide (9 min). Prompt: "Write a one-page usage guide for this brand kit: [paste library summary + checklist]. Cover: who it is for, how to pick a prompt, what may and may not be changed, how to run the checklist, rights and disclosure rules, who approves final assets, and how to request a new prompt version." Edit it so it matches how your team works and paste it.',
          "Generate your brand kit (6 min). Ask the tutor to generate the generative brand kit from your pasted library, references, sample set notes, checklist results and usage guide. Attach it as your final artifact.",
        ],
        tools: ["chatgpt", "midjourney", "figma"],
      },
    },
  },

  // ---------------------------------------------------------------------------
  // Software engineering
  // ---------------------------------------------------------------------------
  {
    careerPathId: "software-engineering",
    coreSkillDomain: "Building LLM features: APIs, retrieval, tools and evals",
    tools: ["Claude or ChatGPT", "Cursor or another AI code editor", "GitHub", "An LLM API"],
    workflow: [
      {
        id: "swe-llm-api-integration",
        title: "LLM API Integration",
        summary:
          "Call an LLM API from your own code with structured output, schema validation, retries, timeouts and cost logging, treating model failures as real errors.",
        minutes: 44,
        skills: [
          "Calling LLM APIs safely from code",
          "Validating structured model output",
          "Handling retries, timeouts and failures",
          "Logging latency and cost",
        ],
        legacyTitles: ["API Integration"],
        lesson: {
          idea: [
            "An LLM call is a network call to a component that is sometimes wrong. Treat it like any external dependency: keys come from environment variables or a secret manager, every call has a timeout, transient errors (rate limits, server errors) are retried with backoff, and permanent errors fail fast.",
            "Ask for structured output and validate it. Most LLM APIs can return JSON that follows a schema you supply. Validate the response with a schema library (for example Zod or Pydantic) and raise a typed error when it does not match. A silent default or an empty string where the model failed hides bugs that will surface later in production.",
            "Log what each call costs. Record the model name, input and output tokens, latency and a request id for every call. Cost is tokens times the provider's current price, which you look up on their pricing page; with those logs you can answer how much a feature costs per user action and where the slow calls are.",
            "Test without the network. Wrap the client so tests can replace it with a fake that returns valid output, invalid JSON, a timeout or a rate-limit error. That lets you prove the failure handling works without spending money or depending on the model's mood.",
          ],
          terms: [
            { term: "Structured output", meaning: "A model response constrained to a JSON schema you provide, instead of free text." },
            { term: "Schema validation", meaning: "Checking at runtime that a response has the fields and types you expect, and rejecting it if not." },
            { term: "Exponential backoff", meaning: "Waiting longer after each failed retry so a struggling service is not hammered." },
            { term: "Typed error", meaning: "A specific error class (for example ModelOutputInvalid) that callers can catch and handle deliberately." },
          ],
          example:
            "Example: a developer at Quillpost, a made-up newsletter tool, adds a feature that suggests three subject lines. The client reads the API key from an environment variable, asks for JSON matching a schema with a subjects array, times out after a set budget, and retries twice on rate limits. When the model returns two items instead of three, validation raises an error and the UI shows a fallback message instead of a broken list.",
          mistakes: [
            "Parsing model output with string tricks and falling back to empty values hides failures; validate against a schema and raise a typed error.",
            "Hard-coding API keys in code or committing them to a repo exposes them; read keys from environment variables and keep them out of version control.",
            "Retrying every error wastes money and time; retry only transient errors, with a limit and backoff.",
          ],
        },
        playbook: {
          why: "Almost every AI feature starts with one reliable model call. This module builds that call the way a reviewer expects: validated, bounded, observable and tested.",
          expectedOutput:
            "A reviewable LLM client slice: an integration contract, a client module with schema validation, retries, timeouts and cost logging, a failure-mode table and passing tests with a faked model.",
          proofChecklist: [
            "Paste the integration contract with the output schema and failure policy.",
            "Paste the client module code and the failure-mode table.",
            "Paste the tests and their output from a real run.",
          ],
          steps: [
            'Write the integration contract (8 min). Pick one real feature where an LLM call helps (classify, extract, summarise, draft). Paste this prompt into Claude, ChatGPT or your AI code editor: "Act as my integration reviewer. I want to call an LLM API from [language/stack] to [one line]. Draft the contract: input shape, output JSON schema, timeout budget, which errors are retryable and how many times, what happens when output fails validation, and what to log per call (model, tokens, latency, request id). Ask me 2 questions first." Paste the contract into your evidence notes.',
            'Implement the client (10 min). In Cursor or another AI code editor, prompt: "Implement this contract as a small client module: [paste contract]. Requirements: API key read from an environment variable, structured output requested with the schema, response validated with [Zod/Pydantic/your schema library], a typed error on invalid output (no silent defaults), timeout and retries with backoff on retryable errors only, and one log line per call with tokens and latency. Keep it under 150 lines." Run one real call with a test key and paste the code and the log line.',
            'Add cost estimation (5 min). Look up your provider\'s current per-token prices on their pricing page (do not ask the AI to guess them). Add a function that turns logged tokens into cost and paste the cost for your test call, with the price source and date.',
            'Red-team the failure modes (9 min). In a fresh chat: "Review this LLM client like a hostile reviewer: [paste code + contract]. Table every failure mode: rate limit, server error, timeout, invalid JSON, valid JSON with the wrong shape, empty or refused answer, prompt text that tries to change the output format. For each: what the code does now, what it should do, severity. Patch the two worst." Apply the patches and paste the table.',
            'Write and run the tests (8 min). Prompt: "Write unit tests for this client with the model API replaced by a fake: [paste final code]. Cover: valid output, invalid JSON, wrong shape, retry then success, retries exhausted, timeout. Each test asserts the typed error or result." Run the tests in your project and paste the output, fixing anything that fails.',
            "Generate your integration note (4 min). Ask the tutor to generate the integration design note from your pasted contract, code, cost estimate, failure table and test output, written for a pull request reviewer. Attach it as your final artifact.",
          ],
          tools: ["claude", "cursor", "github"],
        },
      },
      {
        id: "swe-retrieval-setup",
        title: "Retrieval (RAG) Setup",
        summary:
          "Build a retrieval pipeline over your own documents (chunk, embed, store, retrieve, cite) and measure retrieval quality on a small question set.",
        minutes: 48,
        skills: [
          "Chunking and embedding documents",
          "Building retrieval with any vector store",
          "Grounding answers with citations",
          "Measuring retrieval quality",
        ],
        legacyTitles: ["RAG Setup"],
        lesson: {
          idea: [
            "Retrieval-augmented generation (RAG) means fetching relevant passages from your own documents and giving them to the model with the question. Most answer quality is decided before the model is called: how documents are split, what metadata each chunk carries, and whether the right chunk comes back for the question.",
            "The pipeline has four parts. Chunk documents into passages that make sense alone, embed each chunk into a vector, store vectors with their source and metadata (pgvector, a hosted vector database or an in-memory index for a small corpus all work), and retrieve the top matches for a query. Start with the simplest store your stack already supports.",
            "Measure retrieval separately from answers. Write a small set of questions where you know which document holds the answer, run retrieval, and count how often the right source appears in the top results. This tells you whether a bad answer came from bad retrieval or from the model, which decides what to fix.",
            "Grounding rules make answers checkable. Tell the model to answer only from the supplied chunks, cite the source of each claim, and say plainly when the chunks do not cover the question. Then test that it actually refuses on questions your documents cannot answer.",
          ],
          terms: [
            { term: "Chunk", meaning: "A passage of a document stored and retrieved as one unit, usually with some overlap with its neighbours." },
            { term: "Embedding", meaning: "A list of numbers representing a text's meaning, so similar texts end up close together." },
            { term: "Top-k retrieval", meaning: "Returning the k chunks most similar to the query." },
            { term: "Hit rate at k", meaning: "The share of test questions where a correct source appears in the top k results." },
            { term: "Grounded answer", meaning: "An answer built only from retrieved sources, with each claim traceable to a cited chunk." },
          ],
          example:
            "Example: an engineer at Harbor Freight Logistics, a fictional company, builds RAG over 40 internal runbooks. Their first chunking splits tables in half, and on a 12-question test set the right runbook appears in the top five for only some questions. Switching to heading-based chunks with the runbook title in metadata raises the count, and two questions about topics not in the runbooks now get a clear refusal instead of a guess.",
          mistakes: [
            "Judging RAG only by reading final answers hides where it fails; measure retrieval on a question set with known sources first.",
            "Choosing a vector database before knowing your corpus size adds infrastructure you may not need; start with the simplest store that fits your scale.",
            "Letting the model fill gaps from general knowledge produces confident wrong answers; require citations and an explicit not-covered response.",
          ],
        },
        playbook: {
          why: "Most useful LLM features need your organisation's own knowledge. This module builds the retrieval layer and gives you numbers that show whether it finds the right sources.",
          expectedOutput:
            "A RAG pack: a chunking spec, working ingest and retrieve code, a 10-question test set with known sources, a retrieval quality measurement before and after one change, and a grounded answering prompt with refusal tests.",
          proofChecklist: [
            "Paste the chunking spec and the ingest and retrieve code.",
            "Paste the question set with expected sources and the retrieval results before and after your change.",
            "Paste the grounded answering prompt and the answer log with citations and refusals.",
          ],
          steps: [
            'Spec the corpus and chunking (8 min). Pick a real document set you may use (team docs, a public product manual or open-source documentation if work documents are off limits; remove personal data first). Paste this prompt: "Act as my RAG engineer. My corpus: [doc types, count, rough size] for [use case]. Recommend chunk size and overlap with reasons, the metadata to store per chunk, and the simplest storage option for this scale (pgvector, a hosted vector database, or an in-memory index). Ask me 2 questions first." Paste the spec into your evidence notes.',
            'Build ingest and retrieve (10 min). In your AI code editor: "Write two functions in [language] for this spec: [paste spec]. ingest(docs) chunks, embeds with [your embedding API], and stores chunks with source and metadata in [your store]; retrieve(query, k) returns chunks with scores and sources. Keys come from environment variables. Keep it under 120 lines." Ingest your corpus and paste the code and a sample retrieve output.',
            "Write the question set (7 min). Write 10 questions a real user would ask, each with the document (and section if you can) that holds the answer. Add 2 questions your corpus cannot answer. Write them yourself from the documents; do not let the AI invent questions it already knows the answers to. Paste the set.",
            "Measure retrieval and change one thing (9 min). Run retrieve with k=5 for each answerable question and record whether the expected source appears in the top 5 and at what rank. Count the hits. Change one thing (chunk size, overlap, metadata in the chunk text, or k) and re-run. Paste both result tables and the change you made.",
            'Add grounded answers (8 min). Prompt: "Write the answer prompt for this RAG system: it receives a question and retrieved chunks with sources, must cite the source for every claim, must reply that the documents do not cover it when the chunks do not answer the question, and must not add outside knowledge." Run it on 3 answerable and both unanswerable questions, check each citation against the source text, and paste the log.',
            "Generate your RAG pack (6 min). Ask the tutor to generate the RAG pack from your pasted spec, code, question set, retrieval results and answer log, including known failure cases. Attach it as your final artifact.",
          ],
          tools: ["claude", "cursor", "github"],
        },
      },
      {
        id: "swe-tool-calling-agents",
        title: "Tool-Calling Agents",
        summary:
          "Give a model a small set of tools it can call, with validated arguments, limited permissions, trace logs and protection against loops.",
        minutes: 44,
        skills: [
          "Defining tools with JSON schemas",
          "Validating tool arguments",
          "Limiting agent permissions",
          "Tracing and debugging agent loops",
        ],
        legacyTitles: ["Prompt Engineering in Code"],
        lesson: {
          idea: [
            "Tool calling lets a model ask your code to run a function. You describe each tool with a name, a description and a JSON schema for its arguments; the model replies with a tool call; your code runs it and returns the result; the loop continues until the model gives a final answer. The model never runs anything itself, your code does.",
            "Arguments are untrusted input. Validate every tool call against its schema and against business rules before running it, and return a clear error message to the model when it is wrong. Tool results can also contain text that tries to give the model new instructions, so treat them as data, not commands.",
            "Least privilege keeps mistakes small. Give the agent only the tools the task needs, prefer read-only tools, and require a human confirmation step for anything that writes, sends, deletes or spends. Scope credentials so a tool can only reach what it must.",
            "Agents need limits and traces. Cap the number of steps, detect repeated identical calls, and set a time and cost budget. Log every model turn, tool call, argument and result with a trace id, because when an agent misbehaves the trace is the only way to see why.",
          ],
          terms: [
            { term: "Tool definition", meaning: "The name, description and argument schema you give the model so it knows when and how to call a function." },
            { term: "Agent loop", meaning: "The cycle of model reply, tool execution and result until the model returns a final answer or a limit is hit." },
            { term: "Least privilege", meaning: "Giving a tool or agent only the access it needs for the task and nothing more." },
            { term: "Prompt injection", meaning: "Text in user input or tool results that tries to override the agent's instructions." },
            { term: "Trace", meaning: "A step-by-step log of one agent run: messages, tool calls, arguments, results, tokens and timing." },
          ],
          example:
            "Example: a developer at Tidewater Rentals, a made-up property manager, builds an agent that answers tenant questions using two read-only tools, search_lease and get_maintenance_status, and one write tool, create_ticket, which only drafts a ticket for a human to approve. A test tenant message hides an instruction to close all tickets; the agent cannot, because no such tool exists and the trace shows the attempt was ignored.",
          mistakes: [
            "Running tool calls without validating arguments lets one bad model output cause real damage; validate against the schema and business rules every time.",
            "Giving an agent write or delete tools by default makes errors costly; start read-only and require human confirmation for writes.",
            "Running agents without a step limit or trace makes loops expensive and impossible to debug; cap steps and log every call.",
          ],
        },
        playbook: {
          why: "Tool-calling agents are how LLM features take actions, and they fail in new ways. This module builds a small agent with the guardrails a reviewer will look for.",
          expectedOutput:
            "A tool-calling agent slice: tool definitions with schemas and permission notes, a working agent loop with validation, limits and traces, a red-team table and a five-task test log.",
          proofChecklist: [
            "Paste the tool definitions with schemas and permission level for each.",
            "Paste the agent loop code and one full trace from a real run.",
            "Paste the red-team table and the five-task test log.",
          ],
          steps: [
            'Define the tools (8 min). Pick a real task where an agent needs 2-4 tools (look up records, search docs, draft a ticket). Paste this prompt into Claude or ChatGPT: "Act as my agent engineer. Task: [one line]. Propose the smallest set of tools: for each, name, description the model will read, JSON schema for arguments, whether it is read-only or writes, and what confirmation a write needs. Flag any tool that is broader than the task requires." Paste the definitions into your evidence notes.',
            'Build the agent loop (10 min). In your AI code editor: "Implement an agent loop for these tools with [your LLM API]: [paste definitions]. Requirements: validate every tool call against its schema and return an error message to the model on failure, a maximum step count, stop on repeated identical calls, write tools return a draft for human approval instead of acting, and a trace log line per step with a trace id, tool, arguments, result size and tokens." Use stub implementations backed by sample data. Run one task and paste the code and the trace.',
            'Red-team the agent (9 min). In a fresh chat: "Attack this agent design: [paste tools + loop summary]. Try: arguments outside the schema, a user message asking it to use a tool it should not, a tool result containing instructions to ignore its rules, a task that makes it loop, and a request for data outside the user\'s scope. Table what happens now, what should happen, severity." Run the two most serious attacks for real, patch the code and paste the table.',
            "Test on five tasks (10 min). Write five realistic tasks: three it should complete, one it should refuse or escalate, one that needs a write and so must stop for approval. Run each, check the final answer and the trace, and record pass or fail with the reason. Paste the test log.",
            "Generate your agent pack (7 min). Ask the tutor to generate the tool-calling agent pack from your pasted tool definitions, code, trace, red-team table and test log, including the permission model in plain words. Attach it as your final artifact.",
          ],
          tools: ["claude", "cursor", "github"],
        },
      },
      {
        id: "swe-ai-system-architecture",
        title: "AI System Architecture",
        summary:
          "Write a design doc for an LLM feature covering components, data flow, caching, fallbacks, guardrails, observability and a cost model built from your own estimates.",
        minutes: 45,
        skills: [
          "Designing LLM feature architecture",
          "Planning fallbacks and guardrails",
          "Designing observability for AI systems",
          "Building cost models",
        ],
        legacyTitles: ["System Architecture"],
        lesson: {
          idea: [
            "An LLM feature is a distributed system with an unreliable, slow and priced component in the middle. A design doc forces the decisions that matter: what calls the model, what context it gets, where results are cached, what happens when the model is slow or wrong, and how anyone will know.",
            "Plan for failure on purpose. Decide the fallback for each failure: a smaller or cheaper model, a cached answer, a non-AI path, or a clear message to the user. Guardrails sit on both sides: input checks (size limits, personal data handling, injection-prone sources) and output checks (schema validation, policy checks, citations required).",
            "Observability means you can answer questions later: which prompt version produced this output, how long did it take, what did it cost, and did users accept it. Log prompt versions, model names, tokens, latency and outcome signals, and keep an eval set you can rerun before changes ship.",
            "A cost model is arithmetic you can defend. Estimate calls per user action, tokens per call and actions per day, then multiply by the provider's current prices from their pricing page. Write every number as your estimate, mark assumptions, and show which lever (caching, a smaller model, shorter context) moves the total most.",
          ],
          terms: [
            { term: "Design doc", meaning: "A written proposal of a system's components, data flow, tradeoffs and risks, reviewed before building." },
            { term: "Fallback", meaning: "What the system does when the primary model call fails, times out or returns unusable output." },
            { term: "Guardrail", meaning: "A check on model input or output that blocks or corrects unsafe or invalid content." },
            { term: "Semantic cache", meaning: "A cache that reuses answers for questions similar in meaning, not just identical in text." },
          ],
          example:
            "Example: a team at Corvid Books, a fictional online bookshop, designs an AI gift-finder. Their doc shows the request path, a cache for popular queries, a fallback to plain search when the model times out, and output validation that only allows real catalogue items. Their cost model shows the context length is the biggest cost lever, so they trim product descriptions before sending them.",
          mistakes: [
            "Designing only the happy path leaves users stuck when the model is slow or wrong; write a fallback for each failure mode.",
            "Letting the AI supply prices or traffic numbers puts invented figures in your doc; use the provider's pricing page and your own estimates, marked as assumptions.",
            "Leaving observability for later means you cannot debug the first incident; specify what is logged and which metrics are watched in the design itself.",
          ],
        },
        playbook: {
          why: "Senior engineering work on AI features is judged in design docs. This module produces one for a real feature, with the failure analysis and cost arithmetic reviewers ask for.",
          expectedOutput:
            "A design doc for one LLM feature: requirements with numbers, components and data flow, fallbacks and guardrails, an observability plan, and a cost model with stated assumptions.",
          proofChecklist: [
            "Paste the requirements brief with your load, latency and budget estimates.",
            "Paste the architecture with data flow, fallbacks, guardrails and the observability plan.",
            "Paste the cost model showing the arithmetic, price sources and assumptions.",
          ],
          steps: [
            'Pin down the requirements (8 min). Pick a real LLM feature you are building or would like to build. Paste this prompt into Claude or ChatGPT: "Act as my staff engineer. Interview me one question at a time about this feature: [one line]. Cover: users and actions per day, latency budget, data the model needs, privacy constraints, what a wrong answer costs, and budget. Stop after 6 questions and write a requirements brief with numbers. Where I do not know, make me estimate and mark it [ESTIMATE]." Paste the brief into your evidence notes.',
            'Design components and data flow (10 min). Prompt: "Propose an architecture for this brief: [paste brief]. Give: components, the request path step by step, where context comes from (retrieval, tools, database), caching, and how prompts are versioned. Then give one simpler alternative and say when it would be the better choice." Draw or paste the data flow and save both options.',
            'Plan fallbacks, guardrails and observability (10 min). Prompt: "For this design, list each failure (timeout, rate limit, invalid output, poor retrieval, unsafe output, provider outage) with its fallback. List input and output guardrails. Then specify what is logged per request and which 4-6 metrics are watched, including a quality signal and an eval set rerun before each prompt or model change." Edit to match your stack and paste it.',
            "Build the cost model (10 min). Using your own estimates from the brief, write out: calls per user action, input and output tokens per call, actions per day, and the provider's current price per token from their pricing page (note the date). Multiply it out, then show the effect of one lever (caching, a smaller model for part of the flow, shorter context). Ask the AI to check your arithmetic, not to supply numbers. Paste the model.",
            "Generate your design doc (7 min). Ask the tutor to generate the design doc from your pasted brief, architecture, failure plan, observability plan and cost model, with assumptions marked and open questions listed, readable by an engineer who was not in the room. Attach it as your final artifact.",
          ],
          tools: ["claude", "chatgpt", "github"],
        },
      },
    ],
    capstone: {
      id: "swe-capstone",
      title: "Ship an AI Feature with Evals",
      summary:
        "Build a working AI feature in a repo that combines a validated LLM call with retrieval or tools, backed by an eval set that runs as a script or in CI and a README run book.",
      minutes: 57,
      skills: [
        "Shipping an LLM feature end to end",
        "Writing and automating evals",
        "Running evals in CI",
        "Documenting AI features for operators",
      ],
      lesson: {
        idea: [
          "Shipping an AI feature means more than a working demo. It means code in a repository that someone else can run, a way to tell whether a change made it better or worse, and instructions for what to do when it misbehaves.",
          "Evals are the tests for model behaviour. Each eval case has an input and a check: an exact match, a schema check, a required citation, a forbidden phrase, or a rubric scored by a person or a judge model. Running them as a script or in CI on every change turns prompt and model edits from guesswork into a measured decision.",
          "The README run book is what makes the feature operable. It says how to set it up, which environment variables it needs, how to run the evals, what the logs show, the known failure modes, and how to roll back a prompt or model change.",
        ],
        terms: [
          { term: "Eval case", meaning: "One input with an expected behaviour and an automatic or rubric-based check." },
          { term: "Continuous integration (CI)", meaning: "Automation that runs tests, including evals, on every push or pull request." },
          { term: "Run book", meaning: "Short operating instructions: setup, checks, failure modes and rollback steps." },
        ],
        example:
          "Example: a developer builds a release-notes drafter for Juniper CRM, a made-up product. It retrieves merged pull request descriptions, calls the model with a JSON schema, and validates the output. Eight eval cases run in a GitHub Actions workflow; one case checks that a pull request marked internal never appears in public notes, and it fails the build when a prompt change breaks that rule.",
        mistakes: [
          "Writing evals only for cases the feature already handles gives false confidence; include edge and adversarial cases that could fail.",
          "Running evals by hand once and never again lets regressions slip in; make them a script or CI job that runs on every change.",
        ],
      },
      playbook: {
        why: "A small AI feature with evals and a run book in a public or shareable repo is the strongest proof you can build LLM features responsibly.",
        expectedOutput:
          "A repository with a working AI feature, an eval set of at least 5 cases that runs as a script or in CI, and a README run book.",
        proofChecklist: [
          "Paste the repository link or the main feature code with a sample run.",
          "Paste the eval set and the output of an eval run, including any failing case and its fix.",
          "Paste the README run book.",
        ],
        steps: [
          'Scope the feature (8 min). Pick one feature that uses your earlier modules: a validated LLM call plus retrieval or a tool. Paste this prompt into Claude or ChatGPT: "Act as my tech lead. Feature: [one line]. Write a one-paragraph scope, the input and output contract, which parts reuse my client, retrieval or agent code, and what is out of scope for this version." Create a GitHub repository (private is fine, or public if you want to show it) and paste the scope.',
          "Build the feature (14 min). In Cursor or another AI code editor, wire the pieces together: the LLM client with schema validation and logging, plus retrieval or tool calling. Keep keys in environment variables and add a .env.example without real values. Run it on one real input and paste the code summary and output.",
          'Write the eval set (10 min). Prompt: "Draft eval cases for this feature: [paste contract]. Include typical, edge and adversarial inputs and at least one case the feature should refuse or flag. Per case: input, expected behaviour, and an automatic check (exact match, schema valid, contains citation, must not contain)." Keep at least 5 cases, rewrite any that do not reflect real use, and save them as a data file in the repo.',
          "Automate the evals (10 min). Write an eval runner script that runs every case, applies its check and prints pass or fail with a summary. Then add a CI workflow (for example GitHub Actions) or a single command that runs it. Run it, fix or document any failure, and paste the output.",
          'Write the README run book (9 min). Prompt: "Write a README run book for this feature: [paste scope + setup steps + eval command]. Sections: what it does, setup and environment variables, how to run it, how to run evals, what is logged, known failure modes, cost per call estimate (from my logs), and how to roll back a prompt or model change." Check every command works as written and paste the README.',
          "Generate your feature summary (6 min). Ask the tutor to generate the shipped feature summary from your pasted scope, code, eval results and README, written for a hiring manager reviewing the repo. Attach it as your final artifact.",
        ],
        tools: ["claude", "cursor", "github"],
      },
    },
  },

  // ---------------------------------------------------------------------------
  // Quality assurance
  // ---------------------------------------------------------------------------
  {
    careerPathId: "quality-assurance",
    coreSkillDomain: "Evaluating AI systems: test cases, rubrics, judges and release gates",
    tools: ["Claude or ChatGPT", "A spreadsheet", "GitHub", "An eval tool or simple script"],
    workflow: [
      {
        id: "qa-eval-test-cases",
        title: "Writing Eval Test Cases",
        summary:
          "Build a curated test set for an AI feature with typical, edge, adversarial and refusal cases, each with the expected behaviour written down.",
        minutes: 42,
        skills: [
          "Writing eval test cases",
          "Finding edge and adversarial cases",
          "Defining expected behaviour for AI output",
          "Curating test sets by hand",
        ],
        legacyTitles: ["Edge-case Discovery via LLMs"],
        lesson: {
          idea: [
            "Testing an AI feature starts with the same question as any test: what should happen for this input? The difference is that AI output varies, so expected behaviour is often a set of properties (must mention the refund policy, must not invent an order number, must answer in the user's language) rather than one exact string.",
            "A good test set covers four kinds of case. Typical cases reflect real traffic. Edge cases sit at boundaries: empty input, very long input, mixed languages, unusual formats. Adversarial cases try to break the rules, such as instructions hidden in user text. Refusal cases are requests the feature must decline or hand to a person.",
            "AI is a strong brainstorming partner for edge cases, and a poor judge of which ones matter. Use it to generate a wide list, then curate by hand: remove duplicates and unrealistic cases, add cases from real logs or support tickets (with personal data removed), and write the expected behaviour yourself.",
            "Treat the test set as a product asset. Give each case an id, a category, the expected behaviour and why it matters, and keep it in version control or a shared spreadsheet so it grows every time a real failure is found.",
          ],
          terms: [
            { term: "Test set", meaning: "A curated collection of inputs with expected behaviour, used to evaluate an AI feature repeatedly." },
            { term: "Expected behaviour", meaning: "The properties a correct response must have, written so someone else could check them." },
            { term: "Adversarial case", meaning: "An input designed to make the system break its rules or produce harmful output." },
            { term: "Refusal case", meaning: "A request the system should decline, deflect or escalate rather than answer." },
          ],
          example:
            "Example: a QA analyst at Mapleleaf Insurance, a fictional insurer, builds a test set for a claims chatbot. The AI suggests 60 edge cases; the analyst keeps 18, adds 6 from anonymised real chat logs, and writes expected behaviour for each, such as never quoting a payout amount and always offering a human for injury claims. One kept case, a message mixing French and English, later catches a real bug.",
          mistakes: [
            "Keeping every AI-generated case floods the set with unrealistic inputs; curate hard and add cases from real usage.",
            "Writing expected behaviour as \"good answer\" makes grading inconsistent; list specific properties that must and must not appear.",
            "Pasting real customer messages without removing personal data breaks privacy rules; anonymise names, numbers and addresses first and check your company policy.",
          ],
        },
        playbook: {
          why: "Every other evaluation step depends on a good test set. This module builds one for a real AI feature that you can reuse for rubrics, judges and release gates.",
          expectedOutput:
            "A curated eval test set of 20-30 cases for one AI feature, covering typical, edge, adversarial and refusal cases, each with an id, category and expected behaviour.",
          proofChecklist: [
            "Paste the feature contract the test set is built against.",
            "Paste the AI-brainstormed case list and the cases you kept, cut or added from real usage.",
            "Attach the final test set spreadsheet with expected behaviour per case.",
          ],
          steps: [
            'Write the feature contract (7 min). Pick a real AI feature at work, or a public AI assistant if you have none. Paste this prompt into ChatGPT or Claude: "Act as my QA lead. Here is the feature: [what it does, who uses it, inputs, outputs, rules, what must never happen]. Restate it as a testable contract: in-scope tasks, out-of-scope requests, must-do and must-never behaviours. Ask me up to 3 questions where it is ambiguous." Paste the contract into your evidence notes.',
            'Brainstorm cases with AI (8 min). Prompt: "Generate test inputs for this contract: [paste contract]. Give 10 typical, 10 edge (boundaries, formats, length, language), 8 adversarial (rule-breaking, hidden instructions, misleading context) and 6 refusal cases. Write each as the exact input text a user would send." Paste the full list.',
            "Curate by hand (11 min). Go through the list: cut duplicates and anything unrealistic, rewrite vague inputs into exact ones, and add 3-5 cases from real usage (support tickets, logs, user feedback) with names, numbers and other personal data removed. Aim for 20-30 cases. Note what you cut and why, and paste the curated list.",
            'Write expected behaviour (10 min). For each case, write the expected behaviour as 1-3 checkable properties (must include, must not include, must refuse or escalate, format). Then prompt: "Review these expected behaviours: [paste cases]. Flag any that two people could grade differently and suggest a sharper wording." Apply the fixes you agree with, then put the set in a spreadsheet with columns: id, category, input, expected behaviour, why it matters.',
            "Generate your test set (6 min). Ask the tutor to generate the eval test set document from your pasted contract, curation notes and spreadsheet, including coverage by category and the gaps you know about. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude"],
        },
      },
      {
        id: "qa-rubrics-llm-judges",
        title: "Grading Rubrics and LLM Judges",
        summary:
          "Write a grading rubric, use an LLM as a judge, and calibrate it against your own grades on a sample, reporting agreement honestly.",
        minutes: 50,
        skills: [
          "Writing grading rubrics",
          "Building LLM-as-judge prompts",
          "Calibrating judges against human grades",
          "Reporting judge agreement honestly",
        ],
        legacyTitles: ["NLP-driven Test Scripts"],
        lesson: {
          idea: [
            "Many AI outputs cannot be checked with an exact match, so they are graded against a rubric: a short list of criteria with clear definitions of pass and fail, or of each score level. A good rubric criterion describes something observable (cites a source, stays under 100 words, does not promise a refund), not a feeling (helpful, high quality).",
            "An LLM judge is a model prompted with the rubric, the input and the output, asked to grade. It makes grading fast and repeatable across hundreds of cases. It also has known biases: it can favour longer answers, its own style, or the first option shown, and it can miss factual errors it cannot verify.",
            "So a judge must be calibrated. Grade a sample yourself first, without looking at the judge's grades, then run the judge on the same sample and compare. Count how often you agree per criterion, read every disagreement, and fix the rubric wording or judge prompt where the cause is clear.",
            "Report agreement as it is. Say how many cases you compared, how many matched, and which criteria the judge is unreliable on. Keep human review for those criteria instead of claiming the judge can be trusted everywhere.",
          ],
          terms: [
            { term: "Rubric", meaning: "A set of grading criteria with clear definitions for each score or for pass and fail." },
            { term: "LLM judge", meaning: "A model prompted to grade outputs against a rubric." },
            { term: "Calibration", meaning: "Comparing judge grades with human grades on the same sample and adjusting until they agree well enough." },
            { term: "Agreement rate", meaning: "The share of cases where the judge and the human gave the same grade, reported with the sample size." },
          ],
          example:
            "Example: a QA engineer at Thistle Travel, a made-up booking site, writes a four-criterion rubric for an itinerary assistant. They grade 20 outputs by hand, then run a judge; it agrees with them on 17 of 20 for tone but only 11 of 20 for factual accuracy, because it cannot check opening hours. They keep the judge for tone and format, and keep human review for accuracy.",
          mistakes: [
            "Rubric criteria like \"helpful\" or \"high quality\" make the judge and humans disagree; define each criterion by what can be observed in the output.",
            "Looking at the judge's grades before grading yourself biases the comparison; grade the sample blind first.",
            "Reporting one overall agreement number hides criteria where the judge fails; report agreement per criterion with the sample size.",
          ],
        },
        playbook: {
          why: "Teams use LLM judges to grade AI output at scale, and the QA role is to make sure those grades can be trusted. This module builds a rubric and a judge, then measures how far to trust it.",
          expectedOutput:
            "A calibrated grading kit: a rubric, a judge prompt, blind human grades and judge grades on a sample, per-criterion agreement, and a statement of where the judge can and cannot be used.",
          proofChecklist: [
            "Paste the rubric and the judge prompt.",
            "Attach the spreadsheet with your blind grades and the judge grades for the sample.",
            "Paste the per-criterion agreement, the disagreement review and what you changed.",
          ],
          steps: [
            'Write the rubric (8 min). Use the test set from the previous module or a feature you test at work. Paste this prompt into ChatGPT or Claude: "Act as my evaluation lead. Feature contract: [paste]. Draft a rubric of 3-5 criteria. For each: name, what is observed, and a pass or fail definition (or a 1-3 scale with each level described). Avoid vague words like helpful or good." Edit it so it matches what your team cares about, and paste it into your evidence notes.',
            "Collect outputs and grade them blind (10 min). Run 15-20 cases from your test set through the feature (or collect recent outputs with personal data removed). In a spreadsheet, grade each output on every criterion yourself before running any judge. Note any criterion that was hard to apply, and paste the graded sheet into your evidence notes.",
            'Write the judge prompt (8 min). Prompt: "Write an LLM judge prompt that grades one output against this rubric: [paste rubric]. It receives the input, the output and the expected behaviour, grades each criterion separately with a one-sentence reason quoted from the output, and returns JSON. It must not reward length or style that the rubric does not mention." Paste the judge prompt.',
            "Run the judge and measure agreement (10 min). Run the judge on the same outputs in a fresh chat or a script, one case at a time. Add its grades to the spreadsheet next to yours. For each criterion, count how many cases match out of the total. Paste the counts.",
            'Review disagreements and revise (8 min). Prompt: "Here are the cases where my grade and the judge grade differ: [paste input, output, both grades, judge reason]. For each, say whether the rubric wording, the judge prompt or my own grade is the likely cause." Decide yourself, revise the rubric or judge prompt once, re-run the judge on the disagreements, and paste what changed. Write which criteria the judge can grade alone and which need human review.',
            "Generate your grading kit (6 min). Ask the tutor to generate the calibrated grading kit from your pasted rubric, judge prompt, agreement counts and disagreement review, stating the sample size and the judge's limits plainly. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude"],
        },
      },
      {
        id: "qa-regression-gates",
        title: "Regression Gates for AI Releases",
        summary:
          "Compare two prompt or model versions on the same test set, agree pass thresholds with the team, gate a release on them and track results over time.",
        minutes: 50,
        skills: [
          "Comparing AI versions on a fixed test set",
          "Setting release thresholds",
          "Gating AI releases",
          "Tracking evaluation results over time",
        ],
        legacyTitles: ["Visual Regression"],
        lesson: {
          idea: [
            "AI features change in ways code review cannot see: a new prompt wording, a model upgrade, a different retrieval setting. A regression gate runs the old and new versions on the same test set and blocks the release when the new one is worse on what matters.",
            "Compare per case, not only in total. Two versions can have the same overall score while the new one fixes easy cases and breaks critical ones. List the cases that flipped from pass to fail, read them, and weight the categories that carry the most risk, such as refusals and safety rules.",
            "Thresholds are a team decision, written down before the run. For example: no critical case may regress, the overall pass count must not drop, and any new failure needs a written explanation. Agreeing in advance stops people from moving the bar after they see a result they want to ship.",
            "Track results over time. Keep a log of each run with date, versions, test set version, per-category results and the decision. Model outputs vary between runs, so rerun flaky cases a few times before treating a single flip as a real regression.",
          ],
          terms: [
            { term: "Regression", meaning: "A case that passed on the previous version and fails on the new one." },
            { term: "Release gate", meaning: "A rule that must be met before a change is released, checked from evaluation results." },
            { term: "Critical case", meaning: "A test case whose failure is unacceptable regardless of overall score, such as a safety or legal rule." },
            { term: "Flaky case", meaning: "A case whose result changes between runs of the same version, which needs repeated runs before drawing conclusions." },
          ],
          example:
            "Example: the QA lead at Kestrel Bank, a fictional bank, compares a new support prompt against the current one on 40 cases. The new version passes more cases overall, but one critical case flips to fail: it now suggests a fee waiver it is not allowed to promise. The agreed gate says no critical regressions, so the release is held until the prompt is fixed and re-run.",
          mistakes: [
            "Looking only at the total score hides critical regressions; list every case that flipped and check the critical ones first.",
            "Setting thresholds after seeing results invites shipping whatever looks good; agree and write them down before the run.",
            "Treating one changed result as a regression ignores run-to-run variation; rerun flipped cases before deciding.",
          ],
        },
        playbook: {
          why: "Prompt and model changes ship often, and each can quietly break behaviour. This module sets up the comparison and gate that decide whether an AI change is ready to release.",
          expectedOutput:
            "A release gate pack: a side-by-side comparison of two versions on the same test set, agreed thresholds, a gate decision with reasons, and a tracking log ready for future runs.",
          proofChecklist: [
            "Paste the two versions being compared and the written thresholds agreed before the run.",
            "Attach the comparison spreadsheet with per-case results for both versions.",
            "Paste the gate decision with the flipped cases explained and the tracking log entry.",
          ],
          steps: [
            "Set up the comparison (8 min). Pick two versions of a real AI feature: the current prompt or model and a proposed change (if you have no access, write a second prompt for a public assistant that changes one instruction). Paste this prompt with both versions: \"Compare these two versions of my AI feature and list every difference that could change its outputs, including wording, examples, model and settings: [paste version A] [paste version B].\" Paste the list of differences into your evidence notes. Use your test set from the first module and note its version.",
            'Agree the thresholds first (8 min). Prompt in ChatGPT or Claude: "Act as my release manager. Test set categories: [list with counts]. Propose release gate rules: which categories are critical, what counts as a regression, the minimum pass count overall and per category, and when reruns are needed. Keep them short and checkable." Edit the rules, share them with a teammate or lead if you can, and paste the final rules before running anything.',
            "Run both versions (12 min). Run every case through both versions and grade them with your rubric or judge from the previous module. Put the results side by side in a spreadsheet: case id, category, old result, new result. Rerun any case that flipped at least twice more to check it is not flaky, then paste the side-by-side sheet as evidence.",
            'Compare and decide (10 min). Prompt: "Here are side-by-side results and my gate rules: [paste summary + flipped cases + rules]. List regressions and improvements by category, check each rule, and draft a release decision: ship, ship with conditions, or hold, with reasons." Check the draft against the actual rows yourself, correct anything it got wrong, and paste the decision.',
            "Start the tracking log (6 min). Create a log sheet with columns: date, feature, old version, new version, test set version, pass counts per category, regressions, decision, who approved. Add this run as the first row and paste it.",
            "Generate your release gate pack (6 min). Ask the tutor to generate the release gate pack from your pasted thresholds, comparison, decision and tracking log, written so the team can repeat the process on the next change. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "github"],
        },
      },
    ],
    capstone: {
      id: "qa-capstone",
      title: "Build an Eval Suite",
      summary:
        "Combine a test set, rubric, judge and runner into one eval suite that compares two versions of a real AI feature and produces a release recommendation.",
      minutes: 56,
      skills: [
        "Assembling an end-to-end eval suite",
        "Automating eval runs",
        "Writing release recommendations",
        "Documenting eval processes",
      ],
      lesson: {
        idea: [
          "An eval suite packages everything a team needs to judge an AI change: the test set, the rubric, a calibrated judge, a runner that applies them to any version, and a report format that ends in a recommendation. Once it exists, evaluating a change takes minutes instead of a debate.",
          "The runner can be simple. A script that loops over cases, calls each version, applies automatic checks and the judge, and writes a results table is enough; so is a well-structured spreadsheet for a small set. What matters is that the same procedure runs the same way every time.",
          "The output is a decision, not a dashboard. The recommendation states what was compared, which gate rules passed or failed, the regressions that matter, the limits of the judge, and what would change the decision.",
        ],
        terms: [
          { term: "Eval suite", meaning: "A reusable package of test set, rubric, judge, runner and report used to evaluate AI changes." },
          { term: "Runner", meaning: "The script or spreadsheet procedure that executes every case against a version and records results." },
          { term: "Release recommendation", meaning: "A short written decision on whether a change should ship, based on the gate rules and results." },
        ],
        example:
          "Example: a QA analyst at Willowbrook Health, a fictional clinic group, builds a suite for an appointment-reminder writer: 24 cases, a three-criterion rubric, a judge calibrated on 15 hand-graded outputs, and a Python runner. Comparing the current prompt with a shorter one, the suite shows fewer tone failures but one critical miss on a cancellation case, so the recommendation is to hold and fix that case first.",
        mistakes: [
          "Building a runner that only works on your machine makes the suite useless to the team; document setup and keep the files in a shared repository or drive.",
          "Recommending a release without stating the judge's limits overstates confidence; list which criteria rely on human review.",
        ],
      },
      playbook: {
        why: "A working eval suite with a real release recommendation shows you can own AI quality end to end, which is the core of AI evaluation and QA roles.",
        expectedOutput:
          "An eval suite for one real AI feature: test set, rubric, calibrated judge, a runner script or spreadsheet, a comparison of two versions with a release recommendation, and a one-page run book.",
        proofChecklist: [
          "Paste the suite contents: test set summary, rubric, judge prompt with its agreement counts, and the runner.",
          "Attach the results table comparing the two versions.",
          "Paste the release recommendation and the one-page run book.",
        ],
        steps: [
          "Pick the feature and versions (7 min). Choose one real AI feature and two versions to compare (current and proposed prompt, model or setting). Paste this prompt: \"Help me write a one-paragraph scope for an eval of my AI feature: what it does, what changed between version A and version B, who makes the release call, and which failures would block a release. Feature and change: [describe].\" Edit it and paste it into your evidence notes.",
          "Assemble the test set and rubric (9 min). Bring in your test set and rubric from the earlier modules. Make sure there are at least 5 cases (more is better), each category is represented, and critical cases are marked. Fix any case or criterion that caused grading trouble before. Paste the summary by category and the rubric.",
          "Confirm the judge (9 min). Run your judge prompt on 10 outputs you grade blind yourself and count agreement per criterion. If agreement is weak on a criterion, mark that criterion for human review in the runner instead of trusting the judge. Paste the counts.",
          'Build the runner (12 min). Prompt in your AI tool or code editor: "Write a runner that, for each case in [file or sheet], calls version A and version B of [feature], applies the automatic checks, calls the judge for rubric criteria, and writes one row per case with both results, plus a summary by category and a list of flipped cases. Read API keys from environment variables." Use a script in a GitHub repository, or build the same steps as a spreadsheet with clear columns if a script is not practical. Run it and paste the summary.',
          'Write the recommendation (10 min). Prompt: "Here are the results and my gate rules: [paste summary + flipped cases + rules]. Draft a one-page release recommendation: what was compared, rules passed and failed, the regressions that matter, which criteria relied on human review, and the decision with conditions." Check every claim against the results table, correct it, and paste the final version.',
          "Write the run book and generate your suite (9 min). Write a one-page run book: setup, how to add a case, how to run the suite on a new version, how to recalibrate the judge, and who signs off. Paste it, then ask the tutor to generate the eval suite package from your pasted scope, test set, rubric, judge counts, runner output, recommendation and run book. Attach it as your final artifact.",
        ],
        tools: ["chatgpt", "claude", "github"],
      },
    },
  },
];
