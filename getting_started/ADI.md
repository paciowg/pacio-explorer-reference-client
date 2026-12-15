# Advance Healthcare Directive Interoperability (ADI)

Create a minimally structured portable medical order (PMO). Explorer records details such as who authored and signed the order and embeds the source form as a PDF.

[Connect to the PACIO sandbox and select a synthetic patient](GUIDE.md#connect-to-a-fhir-server-and-select-a-patient). You need a test practitioner role (`PractitionerRole`) for the author and authenticator fields, and a PDF with fictional content. For example, save a page labeled `Test portable medical order` as a PDF.

## Create an ADI minimally structured document (MSD)

1. On the patient summary, select **Documents**. Under **Advance Healthcare Directives**, select **Create ADI PMO**.
2. Keep **PACIO Sandbox** as the **Destination FHIR server** and **Document status** set to **Final**.
3. Select a test role for **Author (PractitionerRole)**. For **Attester party**, select the synthetic patient. For **Authenticator party**, confirm or select a test practitioner role.
4. Confirm **Date signed** and **Relevant through** for your test scenario. Leave **Facilitator**, **Data enterer**, and **Custodian (Organization)** as shown for this exercise.
5. Under **Source form PDF**, choose your test PDF.

   ![Screenshot of the ADI PMO form with the signing parties, dates, and test PDF selected.](images/adi-pmo-form.png)

6. Select **Create ADI PMO**. After Explorer returns to **Documents**, open the new entry under **Advance Healthcare Directives**. Check the saved details and open the PDF under **Source Attachments**. Use the **View FHIR JSON** links to inspect the document `Bundle` and its `DocumentReference`.
