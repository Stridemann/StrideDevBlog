export type Social = {
  NAME: string;
  HREF: string;
};

export type GiscusConfig = {
  ENABLED: boolean;
  REPO: string;
  REPO_ID: string;
  CATEGORY: string;
  CATEGORY_ID: string;
};

export type Site = {
  TITLE: string;
  DESCRIPTION: string;
  AUTHOR: string;
  INTRO: string;
  EMAIL: string;
};

export type Metadata = {
  TITLE: string;
  DESCRIPTION: string;
};

export type Socials = Social[];
