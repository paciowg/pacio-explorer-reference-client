# Transitions of Care (TOC)

Create a transfer summary using one or two sections of existing patient data. [Connect to the PACIO sandbox and select a synthetic patient](GUIDE.md#connect-to-a-fhir-server-and-select-a-patient) with a problem, a vital sign, or another eligible record. You also need a test practitioner role (`PractitionerRole`) and organization (`Organization`) on the sandbox.

## Create a TOC document

1. On the patient summary, select **Documents**. Under **Transitions of Care Documents**, select **Create TOC document**.
2. Keep **PACIO Sandbox** as the **Destination FHIR server**. Enter a **Title** you can find again, such as `Connectathon test transfer summary`. Keep **Document status** set to **Final**.
3. Select a test practitioner role as **Author** and a test organization as **Custodian**.
4. Under **Required document sections**, check one record in **Problems** or **Vital Signs**, or select an available record in another section. Add a record from a second section if you want to test more than one. The document needs at least one selected record.
5. Review the **Empty reason** for each section with no selections. Keep **No information available** where it fits your test scenario, or choose a different reason. Explorer includes all 15 sections and records a reason for each empty section.

   ![Screenshot of the TOC form with the title entered, author and custodian selected, allergy selected, and an empty section showing No information available.](images/toc-document-details.png)

6. Select **Create TOC document**. After Explorer returns to **Documents**, open the new entry under **Transitions of Care Documents**. Check that your selected records and empty reasons appear. Use the **View FHIR JSON** links to inspect the document `Bundle` and its `DocumentReference`.
