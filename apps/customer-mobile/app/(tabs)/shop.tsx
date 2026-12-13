import { Redirect, type Href } from "expo-router";
import { useApp } from "../../src/context/AppContext";

/** Legacy Shop route — redirect to Products or Deals. */
export default function ShopRedirect() {
  const { bundle } = useApp();
  const features = bundle?.config.settings.features ?? {};
  if (features.product_catalog) {
    return <Redirect href={"/(tabs)/products" as Href} />;
  }
  return <Redirect href={"/(tabs)/deals" as Href} />;
}
