namespace BlazorDemo.DataProviders.Implementation {
    // The offline map mock (wwwroot/lib/mock-azure-maps.js) ignores keys; never ship real provider keys.
    public class MapApiKeyProvider : IMapApiKeyProvider {
        public string GetBingProviderKey() => "offline-mock";
        public string GetAzureProviderKey() => "offline-mock";
    }
}