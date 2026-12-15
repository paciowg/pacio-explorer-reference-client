# Personal Functioning and Engagement (PFE)

Create a draft oral diet order and a draft request for a feeding spoon. Start by [connecting to the PACIO sandbox and selecting a synthetic patient](GUIDE.md#connect-to-a-fhir-server-and-select-a-patient).

## Create a nutrition order

1. On the patient summary, select **Clinical Information**. Under **Nutrition Orders**, select **Create Nutrition Order**.
2. Keep **PACIO Sandbox** as the **Destination FHIR server**. In **Order**, keep **Status** set to `draft`, **Intent** set to `order`, and today's **Order date**.
3. Under **Allergies and intolerances (required)**, choose **Select existing allergy records** and check at least one record that fits the test scenario. If your scenario calls for **No known food allergies**, choose that option. Explorer reuses or creates a record for that statement.
4. Check **Include oral diet**. Under **Diet types**, select **Decreased sodium diet**. Leave **Include supplements** and **Include enteral formula** unchecked.

   ![Screenshot of the nutrition order form with an allergy choice and the Decreased sodium diet selected.](images/pfe-nutrition-order.png)

5. Select **Create Nutrition Order**. After Explorer returns to **Clinical Information**, expand the new entry under **Nutrition Orders** and check the diet type. To inspect the saved `NutritionOrder`, select **View FHIR JSON**.

## Create a device request

1. On **Clinical Information**, find **Devices** and select **Create Device Request**.
2. Keep **PACIO Sandbox** as the **Destination FHIR server**. Set **Device type** to **Zimmer frame**. Explorer fills in the device name and its test identifier.
3. In **Request**, keep **Status** set to `draft`, **Intent** set to `order`, and today's **Authored date**.

   ![Screenshot of the device request form with Zimmer frame selected and its generated device identifier visible.](images/pfe-device-request.png)

4. Select **Create Device Request**. Explorer creates both a `Device` and a `DeviceRequest`. After Explorer returns to **Clinical Information**, expand the new request under **Devices** and check the linked Zimmer frame device. Use the **View FHIR JSON** links to inspect both records.
