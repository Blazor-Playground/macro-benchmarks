using System;
using System.Net.Http;
using System.Threading.Tasks;
using BlazorDemo.Configuration;
using BlazorDemo.DataProviders;
using BlazorDemo.DataProviders.Implementation;
using BlazorDemo.Services;
using BlazorDemo.Wasm.DataProviders.Implementation;
using BlazorDemo.Wasm.DataProviders.TransportInfrastructure;
using DevExpress.Blazor.DocumentMetadata;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.AspNetCore.Components.WebAssembly.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace BlazorDemo.Wasm {
    public class Program {
        public static async Task Main(string[] args) {
            var builder = WebAssemblyHostBuilder.CreateDefault(args);

            var services = builder.Services;

            services.AddDemoServices();
            services.AddScoped<RenderTracker>();
            services.AddTransient<EntityDataContainer>();

            services.AddTransient<RemoteDataProviderLoader>();

            services.AddSingleton<ISalesInfoDataProvider, SalesInfoDataProvider>();
            services.AddSingleton<IExperimentResultDataProvider, ExperimentResultDataProvider>();
            services.AddSingleton<IPopulationCorrelationDataProvider, PopulationCorrelationDataProvider>();
            services.AddSingleton<IScatterRandomDataProvider, ScatterRandomDataProvider>();
            services.AddSingleton<IFinancialSeriesDataProvider, FinancialSeriesDataProvider>();
            services.AddSingleton<IChartDrillDownDataProvider, ChartDrillDownDataProvider>();
            services.AddSingleton<IPopulationStructureDataProvider, PopulationAgeStructureDataProvider>();
            services.AddSingleton<ICurrencyExchangeDataProvider, UsdJpyDataProviderWasm>();
            services.AddSingleton<IVehiclesXmlFileContentProvider, VehiclesXmlFileContentProviderWasm>();
            services.AddSingleton<IIssuesDataProvider, IssuesDataProvider>();
            services.AddSingleton<IWeatherSummaryDataProvider, WeatherSummaryDataProviderWasm>();
            services.AddSingleton<IWorldcitiesDataProvider, WorldcitiesDataProvider>();
            services.AddSingleton<IGlobalTemperatureIndexDataProvider, GlobalTemperatureIndexDataProviderWasm>();
            services.AddSingleton<IFileSystemDataProvider, FileSystemDataProviderWasm>();
            services.AddSingleton<IIconMetadataProvider, IconMetadataProviderWasm>();

            // Upstream starts the real-time timers at startup; start them when a page first uses their data instead.
            services.AddSingleton<StockQuoteService>();
            services.AddSingleton<StockQuoteByRegionService>();
            services.AddSingleton<StockQuoteChangeTimerService>();
            services.AddSingleton<IStockQuoteService>(sp => {
                sp.GetRequiredService<StockQuoteChangeTimerService>();
                return sp.GetRequiredService<StockQuoteService>();
            });
            services.AddSingleton<IStockQuoteByRegionService>(sp => {
                sp.GetRequiredService<StockQuoteChangeTimerService>();
                return sp.GetRequiredService<StockQuoteByRegionService>();
            });

            services.AddSingleton<BarGaugeTemperatureMeasurerService>();
            services.AddSingleton<BarGaugeTemperatureMeasurerTimerService>();
            services.AddSingleton<IBarGaugeTemperatureMeasurerService>(sp => {
                sp.GetRequiredService<BarGaugeTemperatureMeasurerTimerService>();
                return sp.GetRequiredService<BarGaugeTemperatureMeasurerService>();
            });

            services.AddSingleton<NetworkSpeedTesterService>();
            services.AddSingleton<NetworkSpeedTesterTimerServiceTimerService>();
            services.AddSingleton<INetworkSpeedTesterService>(sp => {
                sp.GetRequiredService<NetworkSpeedTesterTimerServiceTimerService>();
                return sp.GetRequiredService<NetworkSpeedTesterService>();
            });

            services.AddSingleton<IHistogramDataProvider, HistogramDataProvider>();
            services.AddSingleton<IDocumentProvider, DocumentProviderWasm>();
            services.AddSingleton<IHomesDataProvider, HomesDataProvider>();
            services.AddSingleton<ISalesDataProvider, SalesDataProvider>();
            // Editable should be scoped
            services.AddScoped<INwindDataProvider, NwindDataProvider>();
            services.AddScoped<IEmployeeTaskEditableDataProvider, EmployeeTaskEditableDataProvider>();

            services.AddSingleton<IDemoIconDataProvider, DemoIconDataProvider>();
            services.AddSingleton<IChartBirthLifeDataProvider, ChartBirthLifeDataProvider>();
            services.AddSingleton<IChartApplePriceDataProvider, ChartApplePriceDataProvider>();
            services.AddSingleton<IChartTemperatureDataProvider, ChartTemperatureDataProvider>();
            services.AddSingleton<IChartAverageTemperatureDataProvider, ChartAverageTemperatureDataProvider>();

            services.AddSingleton<IChartContinuousDataProvider, ChartContinuousDataProvider>();
            services.AddSingleton<IChartDiscreteDataProvider, ChartDiscreteDataProvider>();
            services.AddSingleton<IChartSpiderDataProvider, ChartSpiderDataProvider>();
            services.AddSingleton<IChartWindRoseDataProvider, ChartWindRoseDataProvider>();
            services.AddSingleton<ISparklineDataProvider, SparklineDataProvider>();
            services.AddSingleton<ISankeyDataProvider, SankeyDataProvider>();
            services.AddSingleton<IHtmlEditorStringDataProvider, HtmlEditorStringDataProvider>();

            services.AddSingleton<IEmployeeTaskDataProvider, EmployeeTaskDataProvider>();
            services.AddSingleton<ISpaceObjectDataProvider, SpaceObjectDataProvider>();
            services.AddSingleton<ISalesByRegionDataProvider, SalesByRegionDataProvider>();
            services.AddSingleton<ICarouselImageDataProvider, CarouselImageDataProvider>();
            services.AddSingleton<ISalesAmountDataProvider, SalesAmountDataProvider>();
            services.AddSingleton<IRangeSelectorZoomingDataProvider, RangeSelectorZoomingDataProvider>();
            services.AddSingleton<IPopulationDataProvider, PopulationDataProvider>();
            services.AddSingleton<IOrderDataProvider, OrderDataProvider>();
            services.AddSingleton<IMapApiKeyProvider, MapApiKeyProvider>();

            services.AddNotSupportedDemoServices();
#pragma warning disable DX0006
            var client = new HttpClient() { BaseAddress = new Uri(builder.HostEnvironment.BaseAddress) };
            builder.Services.AddSingleton(sp => client);
#pragma warning restore DX0006
            services.AddSingleton<IDemoVersion, DemoVersion>(x => {
                var dxVersion = new Version(AssemblyInfo.Version);
                return new DemoVersion(new Version(dxVersion.Major, dxVersion.Minor, dxVersion.Build).ToString());
            });
            services.AddSingleton<DemoConfiguration>();
            services.AddScoped<DemoThemeService>();
            services.AddScoped<IDemoStaticResourceService, DemoStaticResourceService>();

            services.AddScoped<CspNonceService>();
            services.AddScoped<ICspNonceService>(sp => sp.GetRequiredService<CspNonceService>());
            services.AddScoped<ICspNonceWriter>(sp => sp.GetRequiredService<CspNonceService>());

            builder.RootComponents.AddDocumentMetadata();
            builder.RootComponents.Add<BlazorDemo.Shared.DemoThemeManager>("head::after");
            builder.RootComponents.Add<App>("#app");

            await builder.Build().RunAsync();
        }
    }
}
