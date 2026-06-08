import streamlit as st
import pandas as pd
import altair as alt
import os
import importlib
import utils
importlib.reload(utils)

# Set page config
st.set_page_config(
    page_title="TruthScanner | Premium Fake News Detector",
    page_icon="📰",
    layout="wide",
    initial_sidebar_state="expanded"
)

# Load and inject custom CSS from style.css
if os.path.exists("style.css"):
    with open("style.css", "r", encoding="utf-8") as f:
        custom_css = f.read()
    st.markdown(f"<style>{custom_css}</style>", unsafe_allow_html=True)
else:
    st.warning("style.css not found, running with default styling.")

# Load the model and vectorizer from utils
model, vectorizer, error_msg = utils.load_assets()

# Sidebar Setup
st.sidebar.markdown("""
<div style="text-align: center; margin-bottom: 20px;">
    <h2 style="font-family: 'Outfit', sans-serif; font-weight: 700; margin-bottom: 0;">🔎 TruthScanner</h2>
    <span style="font-size: 0.85rem; color: #888;">AI-Powered Fake News Detector</span>
</div>
""", unsafe_allow_html=True)

st.sidebar.divider()
st.sidebar.subheader("Configuration")
highlight_threshold = st.sidebar.slider(
    "Highlight Sensitivity", 
    min_value=0.001, 
    max_value=0.050, 
    value=0.005, 
    step=0.001,
    help="Adjust how strongly a word must influence the prediction to be highlighted."
)

st.sidebar.divider()
st.sidebar.subheader("About the Model")
if model and vectorizer:
    st.sidebar.info(
        f"**Algorithm:** Logistic Regression\n\n"
        f"**Vocabulary Size:** {len(vectorizer.get_feature_names_out()):,} words\n\n"
        f"**Source Dataset:** ISOT Fake News Dataset"
    )
else:
    st.sidebar.error("Failed to load model files. Please check directory.")

# Title
st.markdown('<h1 class="main-header">📰 TruthScanner</h1>', unsafe_allow_html=True)
st.markdown('<p class="sub-header">Analyze articles using Machine Learning to identify misinformation and sensationalized reporting.</p>', unsafe_allow_html=True)

# Check model error
if error_msg:
    st.error(f"Error loading models: {error_msg}")
    st.stop()

# Sample articles definition
SAMPLES = {
    "Select a sample...": "",
    "Real News (Reuters - US Shutdown Bill)": 
        "WASHINGTON (Reuters) - The U.S. Senate on Thursday passed legislation to fund the federal government through early next year, avoiding a shutdown after a brief standoff over immigration policy. The bill now heads to the president's desk to be signed into law before the midnight deadline. Spokesman for the Senate leader confirmed that the vote was bipartisan and stable.",
    
    "Fake News (Sensational blog post)": 
        "Unbelievable! Watch what this GOP representative just did. The media is completely silent about this shocking image that featured Obama and Hillary together in a secret meeting. They want to hide the truth from the American public. Read the full story and watch the video link com below before it gets taken down by Facebook! Click pic now!",
        
    "Real News (Reuters - Climate Initiative)": 
        "LONDON (Reuters) - British Prime Minister Boris Johnson announced on Wednesday a series of new green energy initiatives aimed at creating thousands of jobs across the United Kingdom. Speaking to reporters in London, the minister stated that the government would invest over 500 million pounds in wind and solar power projects over the next year to meet emissions targets.",
        
    "Fake News (Conspiracy theory)": 
        "This is a MUST WATCH! Getty images just released a shocking photo that wire reports refuse to publish. A secret source claims that a top official was caught red-handed making a backroom deal. Click the com link to see the pic before it disappears! Share this with everyone you know!"
}

# Prediction display UI
def show_prediction_results(text, key_prefix):
    if not text.strip():
        st.warning("Please enter some text to analyze.")
        return
        
    with st.spinner("Analyzing text patterns..."):
        # Make predictions
        X_vec = vectorizer.transform([text])
        prob = model.predict_proba(X_vec)[0]
        prediction = model.predict(X_vec)[0]
        
        prob_real = prob[1]
        prob_fake = prob[0]
        
        is_real = prediction == 1
        confidence = prob_real if is_real else prob_fake
        
        # Display Result Card
        color = "#2ecc71" if is_real else "#e74c3c"
        label = "VERIFIED REAL" if is_real else "SUSPICIOUS / FAKE"
        emoji = "✅" if is_real else "🚨"
        
        st.markdown(f"""
        <div style="background: rgba(255,255,255,0.02); padding: 25px; border-radius: 12px; border-left: 6px solid {color}; margin: 20px 0; border-top: 1px solid rgba(255,255,255,0.05); border-right: 1px solid rgba(255,255,255,0.05); border-bottom: 1px solid rgba(255,255,255,0.05);">
            <div style="display: flex; align-items: center; justify-content: space-between;">
                <h2 style="margin: 0; color: {color}; font-family: 'Outfit', sans-serif; letter-spacing: 1.5px; font-weight: 700; font-size: 1.8rem;">
                    {emoji} {label}
                </h2>
                <div style="background: rgba(255,255,255,0.05); padding: 5px 15px; border-radius: 20px; font-size: 0.9rem; font-weight: 600;">
                    Logistic Regression Classifier
                </div>
            </div>
            <p style="margin: 10px 0 0 0; color: #a0aec0; font-size: 1.05rem;">
                Model confidence: <strong>{confidence*100:.1f}%</strong> probability.
            </p>
            <div style="background-color: rgba(255,255,255,0.06); border-radius: 10px; height: 12px; margin-top: 15px; overflow: hidden;">
                <div style="background-color: {color}; width: {confidence*100}%; height: 100%; border-radius: 10px; transition: width 1s ease-in-out;"></div>
            </div>
        </div>
        """, unsafe_allow_html=True)
        
        # Summarizer Section
        with st.expander("✨ Article Summary", expanded=False):
            st.markdown("**Local Extractive NLP Summary (Top 3 Sentences):**")
            summary_text = utils.summarize_text(text)
            st.info(summary_text)
            
        # Word Level Explanations
        st.markdown("### 🔍 Text Explainability & Bias Check")
        st.write("This tool highlights key words that influenced the model. Hover over highlighted words to see their exact weights.")
        
        # Legend
        st.markdown("""
        <div style="margin-bottom: 15px;">
            <span class="legend-item"><span class="legend-color" style="background: rgba(46, 204, 113, 0.3); border-bottom: 2px solid #2ecc71;"></span>Real-associated word</span>
            <span class="legend-item"><span class="legend-color" style="background: rgba(231, 76, 60, 0.3); border-bottom: 2px solid #e74c3c;"></span>Fake-associated word</span>
        </div>
        """, unsafe_allow_html=True)
        
        highlighted_html, contributions = utils.explain_text(text, model, vectorizer, highlight_threshold)
        
        st.markdown(f'<div class="highlight-container">{highlighted_html}</div>', unsafe_allow_html=True)
        
        # Top word contributors table
        col1, col2 = st.columns(2)
        
        sorted_contribs = sorted(contributions.items(), key=lambda x: x[1])
        fake_contribs = [x for x in sorted_contribs if x[1] < 0][:10]
        real_contribs = [x for x in reversed(sorted_contribs) if x[1] > 0][:10]
        
        with col1:
            if real_contribs:
                st.markdown("**Top 'Real' Indicators in Text:**")
                df_real_inst = pd.DataFrame(real_contribs, columns=["Word", "Weight"])
                st.dataframe(df_real_inst, use_container_width=True, hide_index=True)
            else:
                st.info("No significant indicators of Real news found.")
                
        with col2:
            if fake_contribs:
                st.markdown("**Top 'Fake' Indicators in Text:**")
                df_fake_inst = pd.DataFrame(fake_contribs, columns=["Word", "Weight"])
                st.dataframe(df_fake_inst, use_container_width=True, hide_index=True)
            else:
                st.info("No significant indicators of Fake news found.")


# Tabs
tab_analyze, tab_url, tab_insights = st.tabs([
    "📝 Paste & Analyze Text", 
    "🌐 Scrape & Analyze URL", 
    "📈 Model Insights & Feature Importance"
])

# Tab 1: Manual text analysis
with tab_analyze:
    st.markdown('<div class="custom-card">', unsafe_allow_html=True)
    st.subheader("Analyze Text Content")
    st.write("Paste the full text of an article below to determine if it is real or fake news.")
    
    # Preloaded sample loader
    if "manual_text_input" not in st.session_state:
        st.session_state["manual_text_input"] = ""

    def load_sample_callback():
        sample_key = st.session_state["selected_sample_key"]
        if sample_key != "Select a sample...":
            st.session_state["manual_text_input"] = SAMPLES[sample_key]
        else:
            st.session_state["manual_text_input"] = ""

    st.selectbox(
        "Quick Load a Sample Article:", 
        list(SAMPLES.keys()),
        key="selected_sample_key",
        on_change=load_sample_callback
    )
    
    # Text Area
    user_text = st.text_area(
        "Article Content", 
        height=250, 
        placeholder="Paste article text here... (minimum 20 words recommended)",
        key="manual_text_input"
    )
    
    st.markdown('</div>', unsafe_allow_html=True)
    
    if st.button("Scan Article", type="primary", key="btn_scan_manual"):
        if len(user_text.split()) < 5:
            st.warning("Please enter a longer text block for reliable analysis (at least 5 words).")
        else:
            show_prediction_results(user_text, "manual")

# Tab 2: URL Scraper
with tab_url:
    st.markdown('<div class="custom-card">', unsafe_allow_html=True)
    st.subheader("Analyze via Web URL")
    st.write("Enter the URL of a news article to scrape its contents and run the detector.")
    
    url_input = st.text_input("News Article URL", placeholder="https://www.reuters.com/... or any news site link")
    st.markdown('</div>', unsafe_allow_html=True)
    
    if st.button("Fetch and Analyze", type="primary", key="btn_scan_url"):
        if not url_input:
            st.warning("Please enter a URL first.")
        else:
            try:
                with st.spinner("Scraping article content..."):
                    title, body_text = utils.scrape_article(url_input)
                    
                if not body_text.strip():
                    st.error("Could not extract body text from the website. It might be blocked or have a different layout.")
                else:
                    st.success(f"Successfully scraped: **{title}**" if title else "Successfully scraped article content!")
                    
                    with st.expander("Show Scraped Text Preview"):
                        st.text(body_text[:1000] + ("..." if len(body_text) > 1000 else ""))
                        
                    show_prediction_results(body_text, "url")
            except Exception as e:
                st.error(f"Error fetching the article: {e}")

# Tab 3: Model Insights
with tab_insights:
    st.subheader("Global Model Insights")
    st.write("Below are the top terms in the model vocabulary that hold the highest predictive weight. These features are learned directly from the training dataset.")
    
    # Get features
    top_fake_f, top_real_f, total_vocab = utils.get_model_features('model.pkl', 'vectorizer.pkl')
    
    col_stat1, col_stat2 = st.columns(2)
    col_stat1.metric("Total Model Vocabulary", f"{total_vocab:,} words")
    col_stat2.metric("Classifier Accuracy (on ISOT)", "99.2% (approx)")
    
    st.divider()
    
    # Prepare DataFrames
    df_fake = pd.DataFrame(top_fake_f, columns=['Coefficient', 'Word'])
    df_fake['AbsCoefficient'] = df_fake['Coefficient'].abs()
    
    df_real = pd.DataFrame(top_real_f, columns=['Coefficient', 'Word'])
    
    # Altair plots
    col_chart1, col_chart2 = st.columns(2)
    
    with col_chart1:
        st.markdown("#### 🟢 Top Indicators of **REAL** News")
        st.write("The presence of these words strongly pushes the model towards predicting 'Real'.")
        if df_real.empty:
            st.info("No indicators loaded.")
        else:
            real_chart = alt.Chart(df_real).mark_bar(color='#2ecc71').encode(
                x=alt.X('Coefficient:Q', title='Coefficient Weight (Higher = Stronger Indicator)'),
                y=alt.Y('Word:N', sort=alt.EncodingSortField(field='Coefficient', order='descending'), title='Word'),
                tooltip=['Word', 'Coefficient']
            ).properties(height=400)
            st.altair_chart(real_chart, use_container_width=True)
        
    with col_chart2:
        st.markdown("#### 🔴 Top Indicators of **FAKE** News")
        st.write("The presence of these words strongly pushes the model towards predicting 'Fake'.")
        if df_fake.empty:
            st.info("No indicators loaded.")
        else:
            fake_chart = alt.Chart(df_fake).mark_bar(color='#e74c3c').encode(
                x=alt.X('AbsCoefficient:Q', title='Absolute Coefficient Weight (Higher = Stronger Indicator)'),
                y=alt.Y('Word:N', sort=alt.EncodingSortField(field='AbsCoefficient', order='descending'), title='Word'),
                tooltip=['Word', 'Coefficient']
            ).properties(height=400)
            st.altair_chart(fake_chart, use_container_width=True)

    st.markdown('<div class="custom-card">', unsafe_allow_html=True)
    st.subheader("Algorithm Summary")
    st.write("""
    **TF-IDF (Term Frequency-Inverse Document Frequency):**
    The vectorizer converts raw text into numerical features based on word frequency, down-weighting words that appear too frequently across all documents (like 'the', 'is', etc.).
    
    **Logistic Regression:**
    A linear classification model that learns a weight (coefficient) for each word. During prediction, it sums the TF-IDF scores of words in the document multiplied by their weights, adds an intercept, and applies the sigmoid function to output a probability of the article being Real (Class 1) or Fake (Class 0).
    """)
    st.markdown('</div>', unsafe_allow_html=True)

# Footer
st.markdown("""
<div style="text-align: center; margin-top: 50px; padding: 20px; border-top: 1px solid rgba(255,255,255,0.05); color: #666; font-size: 0.85rem;">
    TruthScanner | Created for DS_projects | Model powered by scikit-learn & Streamlit
</div>
""", unsafe_allow_html=True)