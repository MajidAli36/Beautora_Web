export function targetTypeLabel(t: string): string {
  switch (t) {
    case "service":
      return "Service";
    case "app_product":
      return "App product";
    case "deal":
      return "Deal";
    case "pos_product":
      return "Product";
    default:
      return t;
  }
}
