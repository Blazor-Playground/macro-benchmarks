namespace BlazorDemo;

public sealed record GalleryPage(string Group, string Title, string Path);

/// <summary>
/// The first demo page of every component, in walkthrough order. Paths are relative to the base URI.
/// Drawer, Grid Layout and Layout Breakpoint are omitted because their demos boot a second app instance in an iframe.
/// </summary>
public static class GalleryPages
{
    public static readonly IReadOnlyList<GalleryPage> All =
    [
        new("Data Management", "Grid", "Grid"),
        new("Data Management", "TreeList", "TreeList"),
        new("Data Management", "Filter Builder", "FilterBuilder"),
        new("Data Management", "Pivot Table", "PivotTable"),
        new("Data Editors", "Overview", "Editors"),
        new("Data Editors", "Common Concepts", "CommandButtons"),
        new("Data Editors", "Calendar", "Calendar"),
        new("Data Editors", "CheckBox", "CheckBox"),
        new("Data Editors", "Color Palette", "ColorPalette"),
        new("Data Editors", "ComboBox", "ComboBox"),
        new("Data Editors", "Date Edit", "DateEdit"),
        new("Data Editors", "Date Range Picker", "DateRangePicker"),
        new("Data Editors", "DropDown Box", "DropDownBox"),
        new("Data Editors", "List Box", "ListBox"),
        new("Data Editors", "Masked Input", "MaskedInput"),
        new("Data Editors", "Memo", "Memo"),
        new("Data Editors", "Radio", "Radio"),
        new("Data Editors", "Radio Group", "RadioGroup"),
        new("Data Editors", "Search Box", "SearchEditor"),
        new("Data Editors", "Spin Edit", "SpinEdit"),
        new("Data Editors", "TagBox", "TagBox"),
        new("Data Editors", "Text Box", "TextBox"),
        new("Data Editors", "Time Edit", "TimeEdit"),
        new("Data Visualization", "Bar Gauge", "BarGaugeGeometry"),
        new("Data Visualization", "Charts", "Charts"),
        new("Data Visualization", "Pivot Grid", "PivotGrid"),
        new("Data Visualization", "Range Selector", "RangeSelectorOverview"),
        new("Layout", "Carousel", "Carousel"),
        new("Layout", "Form Layout", "FormLayout"),
        new("Layout", "Splitter", "Splitter"),
        new("Layout", "Stack Layout", "StackLayout"),
        new("Layout", "Tabs", "Tabs"),
        new("Navigation", "Overview", "Navigation"),
        new("Navigation", "Accordion", "Accordion"),
        new("Navigation", "Context Menu", "ContextMenu"),
        new("Navigation", "Menu", "Menu"),
        new("Navigation", "Pager", "Pager"),
        new("Navigation", "Ribbon", "Ribbon"),
        new("Navigation", "Toolbar", "Toolbar"),
        new("Navigation", "TreeView", "TreeView"),
        new("Dialogs and Windows", "DropDown", "DropDown"),
        new("Dialogs and Windows", "Flyout", "Flyout"),
        new("Dialogs and Windows", "Message Box", "MessageBox"),
        new("Dialogs and Windows", "Popup", "Popup"),
        new("Dialogs and Windows", "Toast Notification", "Toast"),
        new("Dialogs and Windows", "Window", "Window"),
        new("Buttons", "Button", "Button"),
        new("Buttons", "Button Group", "ButtonGroup"),
        new("Buttons", "DropDown Button", "DropDownButton"),
        new("Buttons", "Split Button", "SplitButton"),
        new("File Management", "File Input", "FileInput"),
        new("File Management", "Upload", "Upload"),
        new("File Viewers & Editors", "HTML Editor", "HtmlEditor"),
        new("File Viewers & Editors", "Rich Text Editor", "RichEdit"),
        new("Scheduling", "Scheduler", "Scheduler"),
        new("Progress Indication", "Loading Panel", "LoadingPanel"),
        new("Progress Indication", "Progress Bar", "ProgressBar"),
        new("Progress Indication", "Wait Indicator", "WaitIndicator"),
        new("Icon Library", "Icon Explorer", "IconExplorer"),
        new("Icon Library", "Display Icons", "DisplayIcons"),
    ];
}
