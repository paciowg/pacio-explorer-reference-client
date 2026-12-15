# Get started with PACIO Explorer

The [PACIO Project](https://pacioproject.org/) develops FHIR standards to help patients, caregivers, and providers share health information across care settings.

PACIO Explorer is a browser app for viewing patient records and trying out PACIO workflows on a FHIR server. Use this guide for information on how to use PACIO Explorer during a FHIR Connectathon, during independent testing of PACIO implementatio guide (IG) implementations, or just to learn more about the PACIO IGs. For more complete information on supported workflows and technical details, see the [README](../README.md).

## Connect to a FHIR server and select a patient

Use synthetic patient records and files for these exercises. Each exercise saves new records to the server you select.

1. [Open PACIO Explorer](https://paciowg.github.io/pacio-explorer-reference-client/). If you are already connected to another server, select **Disconnect**.
2. Enter `PACIO Sandbox` in **Server label** and `https://gw.interop.community/paciosandbox/open/` in **FHIR base URL**. Select **Connect**. If you have connected to the sandbox before, you can select it under **Previously Connected Servers**.

   ![Screenshot of the connection page with PACIO Sandbox and its FHIR base URL entered.](images/connect-to-fhir-server.png)

3. On **Browse patients**, use **Search patients** to filter the displayed list by name, date of birth, or medical record number (MRN). Select a synthetic patient to open their summary. For the TOC exercise, choose a patient with existing clinical records, such as a problem or a vital sign.

   ![Screenshot of Browse patients with a synthetic patient search entered and the matching patient visible.](images/browse-patients.png)

You can use the same patient for all exercises in this guide. For independent testing on another server, use an open FHIR R4 test server that allows Explorer to read and create records from your browser.

## Table of contents

- [Personal Functioning and Engagement (PFE)](PFE.md) · Create a nutrition order and a device request.
- [Transitions of Care (TOC)](TOC.md) · Create a document with one or two populated sections.
- [Advance Healthcare Directive Interoperability (ADI)](ADI.md) · Create a minimally structured portable medical order with a source PDF.
