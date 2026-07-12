export const branding = {
  officialCollegeName: "Africa Medical College",
  systemName: "AMC ERP",
  subtitle: "College Management System",
  secondaryBrandName: "AMBER",
  logos: {
    college: "/branding/amc-logo.png",
    amber: "/branding/amber-logo.png",
  },
  altText: {
    collegeLogo: "Africa Medical College logo",
    amberLogo: "AMBER logo",
  },
} as const;

export type Branding = typeof branding;
