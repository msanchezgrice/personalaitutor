---
name: job-title-lookup
description: Look up what US employers call a job today, match a work background to job families, and build job search links, using the job-titles server. Use when someone asks what a job title is called now, which jobs fit their experience, or wants job search links for a title.
---

# Job title lookup

Use the job-titles server. It reads a public catalog and stores nothing.

1. Someone names a job title: call `translate_job_title`. If the match is `none`, say so and do not guess; if it is `closest`, say the titles are near matches, not the same job.
2. Someone describes past work: call `match_background`. It is keyword matching, not an assessment of the person. Say so.
3. To read one job in full (posted titles, how tasks are worded in postings now, expected tools): call `get_role_family` with the family id from step 1 or 2.
4. To browse: call `list_role_families`, filtered by field, kind or a word.
5. For search links: call `build_job_search_links` with a title from the catalog and, if given, a place. If the title is rejected, run `translate_job_title` first.

When you give a count, give its date and say it is a title-word match in one job index, not the number of open jobs.
