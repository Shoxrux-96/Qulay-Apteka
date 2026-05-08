import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const region_id = url.searchParams.get("region_id") || "";
    const district_id = url.searchParams.get("district_id") || "";
    const region_name = url.searchParams.get("region_name") || "";
    const district_name = url.searchParams.get("district_name") || "";
    const query = url.searchParams.get("query") || "";

    if (!query || query.length < 2) {
      return new Response(JSON.stringify([]), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Resolve region/district IDs from names if provided
    let resolvedRegionId = region_id;
    let resolvedDistrictId = district_id;

    if (region_name && !region_id) {
      const { data: regionData } = await supabase
        .from("regions")
        .select("id")
        .ilike("name", `%${region_name}%`)
        .limit(1);
      if (regionData && regionData.length > 0) {
        resolvedRegionId = regionData[0].id;
      }
    }

    if (district_name && !district_id) {
      let districtQuery = supabase
        .from("districts")
        .select("id")
        .ilike("name", `%${district_name}%`);
      if (resolvedRegionId) {
        districtQuery = districtQuery.eq("region_id", resolvedRegionId);
      }
      const { data: districtData } = await districtQuery.limit(1);
      if (districtData && districtData.length > 0) {
        resolvedDistrictId = districtData[0].id;
      }
    }

    // Build pharmacy filter
    let pharmacyQuery = supabase
      .from("pharmacies")
      .select("id, name, address, latitude, longitude, region_id, district_id, inn")
      .eq("is_active", true);

    if (resolvedRegionId) pharmacyQuery = pharmacyQuery.eq("region_id", resolvedRegionId);
    if (resolvedDistrictId) pharmacyQuery = pharmacyQuery.eq("district_id", resolvedDistrictId);

    const { data: pharmacies, error: phErr } = await pharmacyQuery;
    if (phErr) throw phErr;
    if (!pharmacies || pharmacies.length === 0) {
      return new Response(JSON.stringify([]), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const pharmacyIds = pharmacies.map((p) => p.id);

    const { data: medicines, error: medErr } = await supabase
      .from("medicines")
      .select("id, name, generic_name, price, cost_price, stock_quantity, unit, category, manufacturer, description, expire_date, barcode, storage_temperature, pharmacy_id, requires_prescription")
      .ilike("name", `%${query}%`)
      .in("pharmacy_id", pharmacyIds)
      .eq("is_active", true)
      .gt("stock_quantity", 0)
      .limit(100);

    if (medErr) throw medErr;

    const pharmacyMap = Object.fromEntries(pharmacies.map((p) => [p.id, p]));

    const results = (medicines || []).map((med) => {
      const ph = pharmacyMap[med.pharmacy_id!];
      return {
        ...med,
        pharmacy_name: ph?.name || "",
        pharmacy_address: ph?.address || "",
        pharmacy_latitude: ph?.latitude || null,
        pharmacy_longitude: ph?.longitude || null,
        pharmacy_inn: ph?.inn || "",
      };
    });

    // Sort by price ascending
    results.sort((a, b) => a.price - b.price);

    return new Response(JSON.stringify(results), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
